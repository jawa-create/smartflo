"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deletePayment } from "@/actions/payments";

export function PaymentDeleteButton({
  paymentId,
  amountLabel,
}: {
  paymentId: string;
  amountLabel: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    if (
      !confirm(
        `Delete this payment of ${amountLabel}? Invoice balances will update so you can take payment again on the correct bill.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await deletePayment(paymentId);
      if (res?.error) {
        alert(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={handleDelete}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-50"
      title="Delete payment"
    >
      <Trash2 size={14} />
      {pending ? "…" : "Undo"}
    </button>
  );
}
