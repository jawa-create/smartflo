"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createPurchaseReturn } from "@/actions/returns";
import { ErrorText, PrimaryButton, fieldClass } from "@/components/ui";

type Line = { batchId: string; name: string; qtyOnHand: number };

export function PurchaseReturnForm({
  purchaseId,
  lines,
}: {
  purchaseId: string;
  lines: Line[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});

  function save() {
    start(async () => {
      const res = await createPurchaseReturn({
        purchaseId,
        lines: lines.map((l) => ({ batchId: l.batchId, qty: qty[l.batchId] ?? 0 })),
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      router.replace(`/purchases/${purchaseId}`);
    });
  }

  return (
    <div className="space-y-3">
      {lines.map((l) => (
        <div key={l.batchId} className="rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
          <p className="font-medium">{l.name}</p>
          <p className="text-xs text-emerald-900/60">Still in stock: {l.qtyOnHand}</p>
          <input
            className={`${fieldClass} mt-2`}
            type="number"
            min={0}
            max={l.qtyOnHand}
            placeholder="Qty to return"
            value={qty[l.batchId] ?? ""}
            onChange={(e) => setQty({ ...qty, [l.batchId]: Number(e.target.value) })}
          />
        </div>
      ))}
      <ErrorText>{error}</ErrorText>
      <PrimaryButton disabled={pending} onClick={save}>
        {pending ? "Saving…" : "Save return"}
      </PrimaryButton>
    </div>
  );
}
