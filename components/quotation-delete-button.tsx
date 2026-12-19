"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteQuotation } from "@/actions/quotations";

export function QuotationDeleteButton({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    if (!confirm("Delete this custom invoice? This cannot be undone.")) return;
    startTransition(async () => {
      try {
        await deleteQuotation(id);
      } catch {
        // redirect throws — ignore
      }
    });
  }

  return (
    <button
      disabled={pending}
      onClick={handleDelete}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-semibold text-red-700 ring-1 ring-red-200 disabled:opacity-50"
    >
      <Trash2 size={16} /> {pending ? "Deleting…" : "Delete invoice"}
    </button>
  );
}
