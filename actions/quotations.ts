"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { parseInputDate } from "@/lib/dates";
import { roundMoney } from "@/lib/money";
import { formatInvoiceNumber, parseInvoiceNumberInput, getQuotationNumberDigits, formatQuotationNumber } from "@/lib/numbers";

const KEEP_LAST = 5;

export type QuotationLineInput = {
  name: string;
  qty: number;
  unitPrice: number;
  complimentary?: boolean;
};

export type QuotationInput = {
  customerName: string;
  date: string;
  number?: number | string;
  lines: QuotationLineInput[];
  discount?: number;
  deliveryCharge?: number;
  notes?: string;
};

function calcTotals(lines: QuotationLineInput[], discount: number, delivery: number) {
  const subtotal = roundMoney(
    lines.reduce((s, l) => (l.complimentary ? s : s + l.qty * l.unitPrice), 0),
  );
  const total = roundMoney(Math.max(0, subtotal - discount + delivery));
  return { subtotal, total };
}

function parseNumber(raw: number | string | undefined) {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw === "string") {
    const parsed = parseInvoiceNumberInput(raw);
    return parsed?.value ?? null;
  }
  const n = Math.floor(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function validateInput(input: QuotationInput) {
  if (!input.customerName?.trim()) return "Customer name is required";
  if (!input.lines?.length) return "Add at least one item";
  for (const l of input.lines) {
    if (!l.name?.trim()) return "Each item needs a name";
    if (!Number.isFinite(l.qty) || l.qty <= 0) return "Each item needs qty greater than 0";
    if (!Number.isFinite(l.unitPrice) || l.unitPrice < 0) return "Price is invalid";
  }
  if (!parseInputDate(input.date)) return "Pick a valid date";
  if (input.number !== undefined && input.number !== "" && !parseNumber(input.number)) {
    return "Invoice number must be a positive number";
  }
  return null;
}

async function pruneOldQuotations() {
  const keep = await prisma.quotation.findMany({
    orderBy: { createdAt: "desc" },
    take: KEEP_LAST,
    select: { id: true },
  });
  const keepIds = keep.map((q) => q.id);
  if (!keepIds.length) return;
  await prisma.quotation.deleteMany({ where: { id: { notIn: keepIds } } });
}

export async function getNextQuotationNumber() {
  await requireUser();
  const last = await prisma.quotation.findFirst({
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const next = (last?.number ?? 0) + 1;
  const digits = Math.max(7, String(last?.number ?? next).length, String(next).length);
  return {
    next,
    digits,
    display: formatInvoiceNumber(next, digits),
  };
}

function mapLines(lines: QuotationLineInput[]) {
  return lines.map((l) => {
    const complimentary = !!l.complimentary;
    const unitPrice = roundMoney(l.unitPrice);
    return {
      name: l.name.trim(),
      qty: l.qty,
      unitPrice,
      lineTotal: complimentary ? 0 : roundMoney(l.qty * unitPrice),
    };
  });
}

export async function createQuotation(input: QuotationInput) {
  await requireUser();
  const err = validateInput(input);
  if (err) return { error: err };

  const discount = roundMoney(Math.max(0, input.discount ?? 0));
  const delivery = roundMoney(Math.max(0, input.deliveryCharge ?? 0));
  const { subtotal, total } = calcTotals(input.lines, discount, delivery);
  const date = parseInputDate(input.date)!;

  let number = parseNumber(input.number);
  if (!number) {
    const suggested = await getNextQuotationNumber();
    number = suggested.next;
  }

  const clash = await prisma.quotation.findUnique({ where: { number } });
  if (clash) {
    const digits = await getQuotationNumberDigits();
    return {
      error: `Invoice number ${formatQuotationNumber(number, digits)} is already used`,
    };
  }

  let q;
  try {
    q = await prisma.quotation.create({
      data: {
        number,
        customerName: input.customerName.trim(),
        customerPhone: "",
        customerCity: "",
        date,
        subtotal,
        discount,
        deliveryCharge: delivery,
        total,
        notes: input.notes?.trim() ?? "",
        lines: { create: mapLines(input.lines) },
      },
    });
  } catch (e) {
    console.error(e);
    return { error: "Could not save invoice. Try again." };
  }

  await pruneOldQuotations();
  revalidatePath("/quotations");
  return { ok: true as const, id: q.id };
}

export async function updateQuotation(id: string, input: QuotationInput) {
  await requireUser();
  const err = validateInput(input);
  if (err) return { error: err };

  const existing = await prisma.quotation.findUnique({ where: { id } });
  if (!existing) return { error: "Invoice not found" };

  const discount = roundMoney(Math.max(0, input.discount ?? 0));
  const delivery = roundMoney(Math.max(0, input.deliveryCharge ?? 0));
  const { subtotal, total } = calcTotals(input.lines, discount, delivery);
  const date = parseInputDate(input.date)!;

  const number = parseNumber(input.number) ?? existing.number;
  const clash = await prisma.quotation.findFirst({
    where: { number, NOT: { id } },
  });
  if (clash) {
    const digits = await getQuotationNumberDigits();
    return {
      error: `Invoice number ${formatQuotationNumber(number, digits)} is already used`,
    };
  }

  try {
    await prisma.$transaction([
      prisma.quotationLine.deleteMany({ where: { quotationId: id } }),
      prisma.quotation.update({
        where: { id },
        data: {
          number,
          customerName: input.customerName.trim(),
          customerPhone: "",
          customerCity: "",
          date,
          subtotal,
          discount,
          deliveryCharge: delivery,
          total,
          notes: input.notes?.trim() ?? "",
          lines: { create: mapLines(input.lines) },
        },
      }),
    ]);
  } catch (e) {
    console.error(e);
    return { error: "Could not update invoice" };
  }

  revalidatePath("/quotations");
  revalidatePath(`/quotations/${id}`);
  return { ok: true as const, id };
}

export async function deleteQuotation(id: string) {
  await requireUser();
  await prisma.quotation.delete({ where: { id } });
  revalidatePath("/quotations");
  redirect("/quotations");
}
