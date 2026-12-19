"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { lockCustomerAccounting } from "@/lib/accounting-lock";
import { parsePaymentDate } from "@/lib/payment-date";
import { round2 } from "@/lib/money";
import {
  recalcCustomerBalance,
  refreshInvoicePaid,
  remainingOpeningBalance,
} from "@/lib/balance";
import { activeShipment, isActiveCodShipment } from "@/lib/shipments";
import { invoiceReturnState } from "@/lib/return-accounting";

const hasOpenCod = {
  shipments: {
    some: {
      type: "cod" as const,
      deliveryStatus: { not: "return_to_origin" },
    },
  },
};

/**
 * Record a shop payment.
 * - invoiceId set → apply only to that invoice (invoice-by-invoice)
 * - otherwise → overall: opening balance first, then oldest unpaid invoices
 */
export async function recordPayment(input: {
  customerId: string;
  amount: number;
  date?: string;
  method?: string;
  notes?: string;
  invoiceId?: string;
}) {
  const user = await requireUser();
  if (input.method === "cod") return { error: "Record courier collections in COD Payment" };
  const amount = round2(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Amount must be more than 0" };
  const date = input.date === undefined ? new Date() : parsePaymentDate(input.date);
  if (!date) return { error: "Choose a valid received date" };

  if (input.invoiceId) {
    const target = await prisma.invoice.findUnique({
      where: { id: input.invoiceId },
      include: { shipments: true },
    });
    const ship = activeShipment(target?.shipments ?? []);
    if (!target || target.customerId !== input.customerId) return { error: "Invoice not found for this customer" };
    if (target.status === "returned") return { error: "This invoice has been returned" };
    if (target.paymentCategory !== "shop" || target.status === "cod" || (ship && isActiveCodShipment(ship))) {
      return { error: "COD invoices do not accept shop payments" };
    }
  }

  await prisma.$transaction(async (tx) => {
    await lockCustomerAccounting(tx, input.customerId);
    if (input.invoiceId) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${input.invoiceId}`}))`;
      const target = await tx.invoice.findUniqueOrThrow({ where: { id: input.invoiceId }, include: { shipments: true } });
      const ship = activeShipment(target.shipments);
      if (target.customerId !== input.customerId || target.paymentCategory !== "shop" || ["cod", "returned"].includes(target.status) || (ship && isActiveCodShipment(ship))) throw new Error("This invoice does not accept shop payments");
    }
    let remaining = amount;
    let openingAmount = 0;
    const notCod = { NOT: hasOpenCod, paymentCategory: "shop" };

    // Overall payments clear pre-September opening debt before invoices
    if (!input.invoiceId) {
      const openDue = await remainingOpeningBalance(tx, input.customerId);
      if (openDue > 0.009 && remaining > 0.009) {
        openingAmount = round2(Math.min(openDue, remaining));
        remaining = round2(remaining - openingAmount);
      }
    }

    const payment = await tx.payment.create({
      data: {
        customerId: input.customerId,
        amount,
        date,
        method: input.method ?? "cash",
        notes: input.notes ?? "",
        openingAmount,
        createdById: user.sub,
      },
    });

    const invoices = input.invoiceId
      ? await tx.invoice.findMany({
          where: {
            id: input.invoiceId,
            customerId: input.customerId,
            ...notCod,
            status: { notIn: ["cod", "returned"] },
          },
          include: { salesReturns: true, lines: { include: { returnLines: true } } },
        })
      : await tx.invoice.findMany({
          where: {
            customerId: input.customerId,
            status: { in: ["unpaid", "partial"] },
            ...notCod,
          },
          orderBy: { date: "asc" },
          include: { salesReturns: true, lines: { include: { returnLines: true } } },
        });

    for (const inv of invoices) {
      if (remaining <= 0) break;
      const due = round2(invoiceReturnState(inv).netTotal - inv.paidAmount);
      if (due <= 0) continue;
      const take = Math.min(due, remaining);
      await tx.paymentAllocation.create({
        data: { paymentId: payment.id, invoiceId: inv.id, amount: take },
      });
      await refreshInvoicePaid(tx, inv.id);
      remaining = round2(remaining - take);
    }

    await recalcCustomerBalance(tx, input.customerId);
  });

  revalidatePath("/");
  revalidatePath("/invoices");
  revalidatePath("/customers");
  revalidatePath(`/customers/${input.customerId}`);
  revalidatePath("/payments");
  revalidatePath("/reports");
  revalidatePath("/reports/annual");
  return { ok: true };
}

/** Remove a mistaken Take payment so it can be recorded on the correct invoice. */
export async function deletePayment(paymentId: string) {
  await requireUser();

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { allocations: true },
  });
  if (!payment) return { error: "Payment not found" };

  if (payment.method === "cod") {
    return { error: "This is a historical COD collection and is read-only" };
  }

  const invoiceIds = [...new Set(payment.allocations.map((a) => a.invoiceId))];
  const hasReturn = await prisma.salesReturn.count({ where: { invoiceId: { in: invoiceIds } } });
  if (hasReturn) return { error: "This payment belongs to a returned sale. Record any money paid back using Refund paid on the invoice." };
  const customerId = payment.customerId;

  await prisma.$transaction(async (tx) => {
    await lockCustomerAccounting(tx, customerId);
    await tx.paymentAllocation.deleteMany({ where: { paymentId } });
    await tx.payment.delete({ where: { id: paymentId } });
    for (const invoiceId of invoiceIds) {
      await refreshInvoicePaid(tx, invoiceId);
    }
    await recalcCustomerBalance(tx, customerId);
  });

  revalidatePath("/");
  revalidatePath("/invoices");
  revalidatePath(`/customers/${customerId}`);
  revalidatePath("/customers");
  revalidatePath("/payments");
  for (const invoiceId of invoiceIds) {
    revalidatePath(`/invoices/${invoiceId}`);
  }
  return { ok: true };
}
