import type { Prisma, PrismaClient } from "@prisma/client";
import { round2 } from "./money";
import { activeShipment, isActiveCodShipment } from "./shipments";
import { invoiceReturnState } from "./return-accounting";

type Db = PrismaClient | Prisma.TransactionClient;

function isShopCreditInvoice(inv: {
  status: string;
  paymentCategory?: string;
  shipments: { type: string; deliveryStatus: string }[];
}) {
  if (inv.status === "returned" || inv.paymentCategory === "cod" || inv.paymentCategory === "legacy_cod") return false;
  const active = activeShipment(inv.shipments);
  if (active && isActiveCodShipment(active)) return false;
  if (inv.status === "cod") return false;
  return true;
}

/** How much of the customer's opening (pre-period) balance is still unpaid. */
export async function remainingOpeningBalance(db: Db, customerId: string) {
  const customer = await db.customer.findUniqueOrThrow({
    where: { id: customerId },
    select: { openingBalance: true },
  });
  const paid = await db.payment.aggregate({
    where: { customerId, method: { not: "cod" } },
    _sum: { openingAmount: true },
  });
  return round2(Math.max(0, customer.openingBalance - (paid._sum.openingAmount ?? 0)));
}

/** Shop credit only — COD parcels are tracked on Shipments, not customer pending. */
export async function recalcCustomerBalance(db: Db, customerId: string) {
  const invoices = await db.invoice.findMany({
    where: { customerId },
    include: { shipments: true, salesReturns: true, lines: { include: { returnLines: true } }, allocations: true },
  });
  const openingDue = await remainingOpeningBalance(db, customerId);
  const balance = round2(openingDue + invoices.filter(isShopCreditInvoice).reduce((s, i) =>
    s + Math.max(0, invoiceReturnState(i).netTotal - i.allocations.reduce((a,p) => a + p.amount, 0)), 0));
  await db.customer.update({ where: { id: customerId }, data: { balance } });
  return balance;
}


export async function refreshInvoicePaid(db: Db, invoiceId: string) {
  const invoice = await db.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: {
      shipments: true,
      salesReturns: true,
      lines: { include: { returnLines: true } },
    },
  });

  const { fullyReturned, netTotal } = invoiceReturnState(invoice);
  const paid = await db.paymentAllocation.aggregate({ where: { invoiceId }, _sum: { amount: true } });
  const paidAmount = round2(paid._sum.amount ?? 0);
  if (fullyReturned) {
    await db.invoice.update({
      where: { id: invoiceId },
      data: { status: "returned", paidAmount },
    });
    return;
  }

  const cod = invoice.paymentCategory === "cod" || invoice.paymentCategory === "legacy_cod" || invoice.status === "cod";
  let status = "unpaid";
  if (invoice.paymentCategory === "cod") status = "cod";
  else if (paidAmount >= netTotal - 0.009) status = "paid";
  else if (cod) status = "cod";
  else if (paidAmount > 0.009) status = "partial";
  await db.invoice.update({
    where: { id: invoiceId },
    data: { paidAmount, status },
  });
}

/**
 * Remove shop (non-COD) payment allocations on an invoice.
 * Used when editing pay mode to Credit / rewriting Paid-with-invoice.
 * COD remittances stay — reverse those from Shipments.
 */
export async function clearShopInvoicePayments(db: Db, invoiceId: string) {
  const allocs = await db.paymentAllocation.findMany({
    where: { invoiceId },
    include: { payment: true },
  });

  for (const a of allocs) {
    if (a.payment.method === "cod") continue;

    await db.paymentAllocation.delete({ where: { id: a.id } });

    const leftover = await db.paymentAllocation.aggregate({
      where: { paymentId: a.paymentId },
      _sum: { amount: true },
      _count: true,
    });
    if ((leftover._count ?? 0) === 0) {
      await db.payment.delete({ where: { id: a.paymentId } });
    } else {
      const newAmount = round2(leftover._sum.amount ?? 0);
      await db.payment.update({
        where: { id: a.paymentId },
        data: { amount: newAmount },
      });
    }
  }
}


export function labelInvoiceStatus(status: string) {
  if (status === "unpaid") return "Credit";
  if (status === "cod") return "COD";
  if (status === "paid") return "Paid";
  if (status === "partial") return "Partial";
  if (status === "returned") return "Returned";
  return status;
}

/** Historical COD records are immutable. Kept for old report callers; never repairs on reads. */
export async function ensureCodAccounting(_db: Db) { void _db; }
