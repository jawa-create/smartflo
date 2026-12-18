import { PageHeader } from "@/components/page-header";
import { ExpenseForm } from "@/components/expense-form";
import { prisma } from "@/lib/prisma";
import { toInputDate } from "@/lib/dates";
import type { ExpenseType } from "@/lib/expenses";
import { notFound } from "next/navigation";
import { redirect } from "next/navigation";
import { isAutoShipmentExpense, monthKey } from "@/lib/report-periods";

export const dynamic = "force-dynamic";

export default async function NewExpensePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;

  if (id) {
    const expense = await prisma.expense.findUnique({ where: { id } });
    if (!expense) notFound();
    if (isAutoShipmentExpense(expense.sourceKey)) redirect(`/expenses/shipments?month=${monthKey(expense.date)}`);
    if (expense.type !== "office" && expense.type !== "household") notFound();

    return (
      <div>
        <PageHeader title={`Add to ${expense.category}`} />
        <ExpenseForm
          existing={{
            id: expense.id,
            type: expense.type as ExpenseType,
            category: expense.category,
            amount: expense.amount,
            date: toInputDate(expense.date),
          }}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Add expenses" />
      <ExpenseForm />
    </div>
  );
}
