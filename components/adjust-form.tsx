"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { adjustStock } from "@/actions/adjustments";
import { ErrorText, Label, fieldClass } from "@/components/ui";

export function AdjustForm({
  batchId,
  expiryDate,
}: {
  batchId: string;
  expiryDate: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="mt-3 space-y-2"
      action={(fd) => {
        start(async () => {
          setError(null);
          const res = await adjustStock(fd);
          if (res?.error) {
            setError(res.error);
            return;
          }
          router.refresh();
        });
      }}
    >
      <input type="hidden" name="batchId" value={batchId} />
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label>Qty +/−</Label>
          <input className={fieldClass} name="qtyDelta" placeholder="e.g. -2" type="number" />
        </div>
        <div>
          <Label>Expiry</Label>
          <input className={fieldClass} name="expiryDate" type="date" defaultValue={expiryDate} />
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      <button
        className="w-full rounded-xl bg-white py-2.5 text-sm font-semibold ring-1 ring-emerald-900/10 disabled:opacity-50"
        disabled={pending}
      >
        {pending ? "Saving…" : "Save qty / expiry"}
      </button>
    </form>
  );
}
