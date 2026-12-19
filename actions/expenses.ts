"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { type ExpenseType } from "@/lib/expenses";
import { parseInputDate } from "@/lib/dates";
import { roundMoney, sumAmounts } from "@/lib/money";
import { isAutoShipmentExpense } from "@/lib/report-periods";

export type ExpenseLineInput = {
  category: string;
  amount: number;
  notes?: string;
};

export async function createExpenses(input: {
  type: ExpenseType;
  date?: string;
  lines: ExpenseLineInput[];
}) {
  const user = await requireUser();
  if (input.type !== "office" && input.type !== "household") {
    return { error: "Pick expense type" };
  }

  const lines = input.lines
    .map((l) => ({
      category: (l.category ?? "").trim(),
      amount: roundMoney(l.amount),
      notes: (l.notes ?? "").trim(),
    }))
    .filter((l) => l.category && l.amount > 0);

  if (!lines.length) return { error: "Add at least one category with an amount" };

  const date = input.date ? parseInputDate(input.date) : new Date();
  if (input.date && !date) return { error: "Date is invalid" };

  await prisma.expense.createMany({
    data: lines.map((line) => ({
      type: input.type,
      category: line.category,
      amount: line.amount,
      date: date ?? new Date(),
      notes: line.notes,
      createdById: user.sub,
    })),
  });

  revalidatePath("/expenses");
  revalidatePath("/");
  revalidatePath("/reports");
  return { ok: true, count: lines.length };
}

/** Add more amounts onto an existing expense row. */
export async function addToExpense(id: string, amounts: number[]) {
  await requireUser();
  const add = roundMoney(sumAmounts(amounts.filter((n) => Number.isFinite(n) && n > 0)));
  if (add <= 0) return { error: "Enter one or more amounts" };

  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) return { error: "Expense not found" };
  if (isAutoShipmentExpense(existing.sourceKey)) return { error: "Update parcel charges in Add & Track Shipment. Add any manual charges as a separate expense." };

  await prisma.expense.update({
    where: { id },
    data: { amount: { increment: add } },
  });

  revalidatePath("/expenses");
  revalidatePath("/");
  revalidatePath("/reports");
  return { ok: true };
}

export async function deleteExpense(id: string) {
  await requireUser();
  const expense = await prisma.expense.findUnique({ where: { id } });
  if (expense && isAutoShipmentExpense(expense.sourceKey)) return { error: "Update the source parcels to change their charges" };
  await prisma.expense.delete({ where: { id } });
  revalidatePath("/expenses");
  revalidatePath("/");
  revalidatePath("/reports");
}
