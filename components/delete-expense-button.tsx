"use client";

import { useTransition } from "react";
import { deleteExpense } from "@/actions/expenses";

export function DeleteExpenseButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="text-xs font-semibold text-red-700"
      disabled={pending}
      onClick={() => {
        if (confirm("Delete this expense?")) {
          start(async () => {
            await deleteExpense(id);
          });
        }
      }}
    >
      Delete
    </button>
  );
}
