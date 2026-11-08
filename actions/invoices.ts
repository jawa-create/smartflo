"use server";

import { revalidatePath } from "next/cache";
import { lockCustomerAccounting, lockInvoiceAccounting } from "@/lib/accounting-lock";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { allocateFefo, StockError } from "@/lib/fefo";
import { round2 } from "@/lib/money";
import { clearShopInvoicePayments, recalcCustomerBalance, refreshInvoicePaid } from "@/lib/balance";
import { nextNumber, parseInvoiceNumberInput, formatInvoiceNumber, maybeBumpInvoiceDigits } from "@/lib/numbers";
import { parseInputDate } from "@/lib/dates";
import { userFacingError } from "@/lib/errors";
import { ORDER_SOURCES } from "@/lib/shipments";

export type InvoiceLineInput = {
  productId: string;
  qty: number;
  freeQty?: number;
  unitPrice: number;
};

export async function createInvoice(input: {
  customerId: string;
  discount?: number;
  deliveryCharge?: number;
  payNow?: number;
  method?: string;
  notes?: string;
  number?: number | string;
  date?: string;
  orderSource?: string;
  paymentCategory?: "shop" | "cod";
  /** Compatibility for an already-open old invoice form; creates no shipment. */
  shipment?: { type: "cod" | "non_cod" } | null;
  lines: InvoiceLineInput[];
}) {
  const user = await requireUser();
  if (!input.customerId) return { error: "Pick a customer" };
  if (!input.lines.length) return { error: "Add at least one product" };
  if (input.paymentCategory && !["shop", "cod"].includes(input.paymentCategory)) return { error: "Choose a valid payment category" };
  if (input.method === "cod") return { error: "Record courier collections in COD Payment" };
  const orderSource = (input.orderSource ?? "").trim();
  if (orderSource && !ORDER_SOURCES.includes(orderSource as (typeof ORDER_SOURCES)[number])) {
    return { error: "Pick a valid order source" };
  }

  try {
    let digitHint: number | undefined;
    if (input.number !== undefined && input.number !== null && input.number !== "") {
      const parsed =
        typeof input.number === "string"
          ? parseInvoiceNumberInput(input.number)
          : {
              value: Math.floor(Number(input.number)),
              digits: String(Math.floor(Number(input.number))).length,
            };
      if (!parsed || parsed.value <= 0) return { error: "Invoice number is invalid" };
      digitHint = parsed.digits;
    }

    const invoice = await prisma.$transaction(
      async (tx) => {
      await lockCustomerAccounting(tx, input.customerId);
      const subtotal = round2(
        input.lines.reduce((s, l) => {
          const freeQty = Math.min(l.qty, Math.max(0, l.freeQty ?? 0));
          return s + (l.qty - freeQty) * l.unitPrice;
        }, 0),
      );
      const discount = round2(Math.max(0, input.discount ?? 0));
      const deliveryCharge = round2(Math.max(0, input.deliveryCharge ?? 0));
      const total = round2(Math.max(0, subtotal - discount + deliveryCharge));
      const isCod = input.paymentCategory === "cod" || (!input.paymentCategory && input.shipment?.type === "cod");
      const payNow = isCod ? 0 : round2(Math.max(0, input.payNow ?? 0));

      let number: number;
      if (input.number !== undefined && input.number !== null && input.number !== "") {
        const parsed =
          typeof input.number === "string"
            ? parseInvoiceNumberInput(input.number)
            : {
                value: Math.floor(Number(input.number)),
                digits: String(Math.floor(Number(input.number))).length,
              };
        number = parsed!.value;
      } else {
        number = await nextNumber(tx, "invoice");
      }
      const taken = await tx.invoice.findUnique({ where: { number } });
      if (taken) {
        throw new StockError(
          `Invoice number ${formatInvoiceNumber(number, digitHint ?? 7)} is already used`,
        );
      }

      const invDate = input.date ? parseInputDate(input.date) : new Date();
      if (input.date && !invDate) {
        throw new StockError("Invoice date is invalid");
      }

      const customer = await tx.customer.findUnique({ where: { id: input.customerId } });
      if (!customer) throw new StockError("Customer not found");

      const inv = await tx.invoice.create({
        data: {
          number,
          customerId: input.customerId,
          date: invDate ?? new Date(),
          subtotal,
          discount,
          deliveryCharge,
          total,
          paidAmount: 0,
          status: isCod ? "cod" : "unpaid",
          paymentCategory: isCod ? "cod" : "shop",
          orderSource,
          notes: input.notes ?? "",
          createdById: user.sub,
        },
      });

      for (const line of input.lines) {
        const freeQty = Math.min(line.qty, Math.max(0, line.freeQty ?? 0));
        const allocations = await allocateFefo(tx, line.productId, line.qty);
        const invLine = await tx.invoiceLine.create({
          data: {
            invoiceId: inv.id,
            productId: line.productId,
            qty: line.qty,
            freeQty,
            unitPrice: line.unitPrice,
            lineTotal: round2((line.qty - freeQty) * line.unitPrice),
          },
        });
        for (const a of allocations) {
          await tx.invoiceLineBatch.create({
            data: {
              invoiceLineId: invLine.id,
              batchId: a.batchId,
              qty: a.qty,
              unitCost: a.unitCost,
            },
          });
        }
      }

      if (payNow > 0) {
        const payment = await tx.payment.create({
          data: {
            customerId: input.customerId,
            amount: Math.min(payNow, total),
            date: invDate ?? new Date(),
            method: input.method ?? "cash",
            notes: "Paid with invoice",
            createdById: user.sub,
          },
        });
        await tx.paymentAllocation.create({
          data: {
            paymentId: payment.id,
            invoiceId: inv.id,
            amount: Math.min(payNow, total),
          },
        });
      }

      if (!isCod) await refreshInvoicePaid(tx, inv.id);
      await recalcCustomerBalance(tx, input.customerId);
      return inv;
      },
      { maxWait: 10_000, timeout: 20_000 },
    );

    if (digitHint) await maybeBumpInvoiceDigits();

    revalidatePath("/");
    revalidatePath("/invoices");
    revalidatePath("/stock");
    revalidatePath("/customers");
    revalidatePath("/invoices/new");
    revalidatePath("/shipments");
    revalidatePath("/expenses");
    return { ok: true, id: invoice.id };
  } catch (e) {
    console.error(e);
    return { error: userFacingError(e, "Could not save invoice") };
  }
}

export async function checkInvoiceNumber(raw: string) {
  await requireUser();
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true as const };
  const parsed = parseInvoiceNumberInput(trimmed);
  if (!parsed) {
    return { ok: false as const, error: "Invoice number must be digits only" };
  }
  const taken = await prisma.invoice.findUnique({ where: { number: parsed.value } });
  if (taken) {
    return {
      ok: false as const,
      error: `Invoice number ${formatInvoiceNumber(parsed.value, parsed.digits)} is already used`,
    };
  }
  return { ok: true as const };
}

export async function updateInvoiceNumber(invoiceId: string, numberInput: string | number) {
  await requireUser();
  const parsed =
    typeof numberInput === "string"
      ? parseInvoiceNumberInput(numberInput)
      : parseInvoiceNumberInput(String(numberInput));
  if (!parsed) return { error: "Number must be digits only" };
  const n = parsed.value;
  const clash = await prisma.invoice.findFirst({
    where: { number: n, NOT: { id: invoiceId } },
  });
  if (clash) return { error: `Invoice ${formatInvoiceNumber(n, parsed.digits)} already exists` };
  await prisma.invoice.update({ where: { id: invoiceId }, data: { number: n } });
  await maybeBumpInvoiceDigits();
  revalidatePath("/invoices");
  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath("/invoices/new");
  return { ok: true };
}

export async function updateInvoiceDate(invoiceId: string, date: string) {
  await requireUser();
  const parsed = parseInputDate(date);
  if (!parsed) return { error: "Pick a valid date" };
  await prisma.invoice.update({ where: { id: invoiceId }, data: { date: parsed } });
  revalidatePath("/");
  revalidatePath("/invoices");
  revalidatePath(`/invoices/${invoiceId}`);
  return { ok: true };
}

/** Replace invoice product lines (returns stock, then re-allocates). Blocked if returns exist. */
export async function updateInvoice(input: {
  invoiceId: string;
  discount?: number;
  deliveryCharge?: number;
  date?: string;
  orderSource?: string;
  payMode?: "paid" | "partial" | "credit" | "cod";
  payAmount?: number;
  lines: InvoiceLineInput[];
}) {
  await requireUser();
  if (!input.invoiceId) return { error: "Invoice missing" };
  if (!input.lines.length) return { error: "Add at least one product" };
  const orderSource = (input.orderSource ?? "").trim();
  if (orderSource && !ORDER_SOURCES.includes(orderSource as (typeof ORDER_SOURCES)[number])) {
    return { error: "Pick a valid order source" };
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        await lockInvoiceAccounting(tx, input.invoiceId);
        const inv = await tx.invoice.findUnique({
          where: { id: input.invoiceId },
          include: {
            lines: { include: { allocations: true, returnLines: true } },
            shipments: true,
            allocations: { include: { payment: true } },
          },
        });
        if (!inv) throw new StockError("Invoice not found");
        if (inv.lines.some((l) => l.returnLines.length > 0)) {
          throw new StockError(
            "This invoice has returns. Create a new invoice for a new purchase.",
          );
        }

        const invDate = input.date ? parseInputDate(input.date) : inv.date;
        if (input.date && !invDate) throw new StockError("Invoice date is invalid");

        const subtotal = round2(
          input.lines.reduce((s, l) => {
            const freeQty = Math.min(l.qty, Math.max(0, l.freeQty ?? 0));
            return s + (l.qty - freeQty) * l.unitPrice;
          }, 0),
        );
        const discount = round2(Math.max(0, input.discount ?? inv.discount));
        const deliveryCharge = round2(Math.max(0, input.deliveryCharge ?? inv.deliveryCharge));
        const total = round2(Math.max(0, subtotal - discount + deliveryCharge));

        // Put sold qty back on the same batches before re-allocating.
        for (const line of inv.lines) {
          for (const a of line.allocations) {
            await tx.batch.update({
              where: { id: a.batchId },
              data: { qtyOnHand: { increment: a.qty } },
            });
          }
        }
        await tx.invoiceLineBatch.deleteMany({
          where: { invoiceLineId: { in: inv.lines.map((l) => l.id) } },
        });
        await tx.invoiceLine.deleteMany({ where: { invoiceId: inv.id } });

        for (const line of input.lines) {
          const freeQty = Math.min(line.qty, Math.max(0, line.freeQty ?? 0));
          const allocations = await allocateFefo(tx, line.productId, line.qty);
          const invLine = await tx.invoiceLine.create({
            data: {
              invoiceId: inv.id,
              productId: line.productId,
              qty: line.qty,
              freeQty,
              unitPrice: line.unitPrice,
              lineTotal: round2((line.qty - freeQty) * line.unitPrice),
            },
          });
          for (const a of allocations) {
            await tx.invoiceLineBatch.create({
              data: {
                invoiceLineId: invLine.id,
                batchId: a.batchId,
                qty: a.qty,
                unitCost: a.unitCost,
              },
            });
          }
        }

        await tx.invoice.update({
          where: { id: inv.id },
          data: {
            date: invDate ?? inv.date,
            subtotal,
            discount,
            deliveryCharge,
            total,
            orderSource: orderSource || inv.orderSource,
          },
        });

        // Manage payment updates when editing invoice
        const wasCod = inv.paymentCategory !== "shop" || inv.status === "cod";
        if (wasCod && input.payMode && input.payMode !== "cod") {
          if (inv.allocations.length) {
            throw new StockError("This invoice has a recorded payment. Reverse it before changing payment status.");
          }
          if (inv.shipments.some((s) => s.type === "cod" && s.deliveryStatus !== "return_to_origin")) {
            throw new StockError("This invoice has a linked COD parcel. Correct it in Previous COD history first.");
          }
          await tx.invoice.update({
            where: { id: inv.id },
            data: { paymentCategory: "shop", status: "unpaid" },
          });
        }
        if (!wasCod && input.payMode === "cod") {
          if (inv.allocations.length) throw new StockError("This invoice already has payments. Preserve its payment history and create a new COD invoice instead.");
          await tx.invoice.update({ where: { id: inv.id }, data: { paymentCategory: "cod", status: "cod" } });
        }

        if (input.payMode && input.payMode !== "cod") {
          if (input.payMode === "credit") {
            // Clear Take payment + "Paid with invoice" so status goes back to Credit
            await clearShopInvoicePayments(tx, inv.id);
          } else if (input.payMode === "paid") {
            const targetPay = total;
            await clearShopInvoicePayments(tx, inv.id);
            if (targetPay > 0.009) {
              const user = await requireUser();
              const payment = await tx.payment.create({
                data: {
                  customerId: inv.customerId,
                  amount: targetPay,
                  date: invDate ?? inv.date,
                  method: "cash",
                  notes: "Paid with invoice",
                  createdById: user.sub,
                },
              });
              await tx.paymentAllocation.create({
                data: {
                  paymentId: payment.id,
                  invoiceId: inv.id,
                  amount: targetPay,
                },
              });
            }
          } else if (input.payMode === "partial") {
            const targetPay = round2(Math.min(total, Math.max(0, input.payAmount ?? 0)));
            await clearShopInvoicePayments(tx, inv.id);
            if (targetPay > 0.009) {
              const user = await requireUser();
              const payment = await tx.payment.create({
                data: {
                  customerId: inv.customerId,
                  amount: targetPay,
                  date: invDate ?? inv.date,
                  method: "cash",
                  notes: "Paid with invoice",
                  createdById: user.sub,
                },
              });
              await tx.paymentAllocation.create({
                data: {
                  paymentId: payment.id,
                  invoiceId: inv.id,
                  amount: targetPay,
                },
              });
            }
          }
        } else if (!wasCod && !input.payMode) {
          // Default: keep create-time payment in sync with total/date when it was the only shop payment
          const withInvoice = inv.allocations.filter(
            (a) => a.payment.notes === "Paid with invoice" && a.payment.method !== "cod",
          );
          const shopAllocs = inv.allocations.filter((a) => a.payment.method !== "cod");
          const wasFullyPaid = inv.paidAmount >= inv.total - 0.009;
          if (wasFullyPaid && withInvoice.length === 1 && shopAllocs.length === 1) {
            const a = withInvoice[0];
            await tx.payment.update({
              where: { id: a.paymentId },
              data: { amount: total, date: invDate ?? inv.date },
            });
            await tx.paymentAllocation.update({
              where: { id: a.id },
              data: { amount: total },
            });
          } else if (input.date && invDate) {
            for (const a of withInvoice) {
              await tx.payment.update({
                where: { id: a.paymentId },
                data: { date: invDate },
              });
            }
          }
        }

        await refreshInvoicePaid(tx, inv.id);
        await recalcCustomerBalance(tx, inv.customerId);
      },
      { maxWait: 10_000, timeout: 20_000 },
    );

    revalidatePath("/");
    revalidatePath("/invoices");
    revalidatePath(`/invoices/${input.invoiceId}`);
    revalidatePath(`/invoices/${input.invoiceId}/edit`);
    revalidatePath("/stock");
    revalidatePath("/customers");
    revalidatePath("/shipments");
    revalidatePath("/reports");
    return { ok: true as const, id: input.invoiceId };
  } catch (e) {
    console.error(e);
    return { error: userFacingError(e, "Could not update invoice") };
  }
}
