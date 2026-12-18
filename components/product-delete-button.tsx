"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteProduct } from "@/actions/products";

export function ProductDeleteButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    if (
      !confirm(
        `Delete "${name}"?\n\nOnly unused products can be deleted. This cannot be undone.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await deleteProduct(id);
      if (res?.error) {
        alert(res.error);
        return;
      }
      router.replace("/stock");
    });
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={handleDelete}
      className="mt-4 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-red-700/80 ring-1 ring-red-200/80 hover:bg-red-50 hover:text-red-800 disabled:opacity-50"
      title="Delete product"
    >
      <Trash2 size={12} />
      {pending ? "Deleting…" : "Delete product"}
    </button>
  );
}
