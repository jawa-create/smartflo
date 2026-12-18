import { prisma } from "./prisma";

export async function nextNumber(
  tx: {
    invoice: { findFirst: typeof prisma.invoice.findFirst };
    purchase: { findFirst: typeof prisma.purchase.findFirst };
    salesReturn: { findFirst: typeof prisma.salesReturn.findFirst };
    purchaseReturn: { findFirst: typeof prisma.purchaseReturn.findFirst };
  },
  model: "invoice" | "purchase" | "salesReturn" | "purchaseReturn",
) {
  const row =
    model === "invoice"
      ? await tx.invoice.findFirst({ orderBy: { number: "desc" }, select: { number: true } })
      : model === "purchase"
        ? await tx.purchase.findFirst({ orderBy: { number: "desc" }, select: { number: true } })
        : model === "salesReturn"
          ? await tx.salesReturn.findFirst({ orderBy: { number: "desc" }, select: { number: true } })
          : await tx.purchaseReturn.findFirst({
              orderBy: { number: "desc" },
              select: { number: true },
            });
  return (row?.number ?? 0) + 1;
}

export function formatInvoiceNumber(n: number, digits: number) {
  const d = Math.max(1, digits);
  return String(Math.floor(n)).padStart(d, "0");
}

export function parseInvoiceNumberInput(raw: string) {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = parseInt(trimmed, 10);
  if (!Number.isFinite(value) || value <= 0) return null;
  return { value, digits: trimmed.length };
}

/** Infer pad width from the highest invoice number already saved (no extra schema field needed). */
export async function getInvoiceNumberDigits() {
  const last = await prisma.invoice.findFirst({
    orderBy: { number: "desc" },
    select: { number: true },
  });
  if (!last) return 7;
  // Keep at least 7 digits; grow if the number itself is longer (e.g. 12345678).
  return Math.max(7, String(last.number).length);
}

export async function getNextInvoiceNumberDisplay() {
  const last = await prisma.invoice.findFirst({
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const next = (last?.number ?? 0) + 1;
  const digits = Math.max(7, String(last?.number ?? next).length, String(next).length);
  return { next, digits, display: formatInvoiceNumber(next, digits) };
}

export async function getQuotationNumberDigits() {
  const last = await prisma.quotation.findFirst({
    orderBy: { number: "desc" },
    select: { number: true },
  });
  if (!last) return 7;
  return Math.max(7, String(last.number).length);
}

export function formatQuotationNumber(n: number, digits: number) {
  return formatInvoiceNumber(n, digits);
}

export async function maybeBumpInvoiceDigits() {
  // Digits are inferred from existing invoice numbers; nothing to persist.
}
