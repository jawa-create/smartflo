"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createSalesReturn } from "@/actions/returns";
import { ErrorText, PrimaryButton, SecondaryButton, fieldClass } from "@/components/ui";

type Line = { id: string; name: string; sold: number; returned: number; unitPrice: number };

export function SalesReturnForm({ invoiceId, lines }: { invoiceId: string; lines: Line[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [restock, setRestock] = useState(true);
  const [reason, setReason] = useState("");

  function save() {
    start(async () => {
      const res = await createSalesReturn({
        invoiceId,
        restock, reason,
        lines: lines.map((l) => ({ invoiceLineId: l.id, qty: qty[l.id] ?? 0 })),
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      router.replace(`/invoices/${invoiceId}`);
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-emerald-900/70">Return selected quantities or the remaining full invoice. Sales, product cost and pending amounts will be reversed for these items. Replacement purchases use a new invoice.</p>
      <SecondaryButton type="button" disabled={pending} onClick={() => setQty(Object.fromEntries(lines.map(l => [l.id, Math.max(0, l.sold - l.returned)])))}>Select full remaining invoice</SecondaryButton>
      {lines.map((l) => {
        const max = l.sold - l.returned;
        return (
          <div key={l.id} className="rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
            <p className="font-medium">{l.name}</p>
            <p className="text-xs text-emerald-900/60">
              Sold {l.sold} · already returned {l.returned}
            </p>
            <input
              className={`${fieldClass} mt-2`}
              type="number"
              min={0}
              max={max}
              disabled={pending || max <= 0}
              aria-label={`Return quantity for ${l.name}`}
              placeholder={`Qty (max ${max})`}
              value={qty[l.id] ?? ""}
              onChange={(e) => setQty({ ...qty, [l.id]: Number(e.target.value) })}
            />
          </div>
        );
      })}
      <label className="block text-sm">Return reason (optional)<input className={fieldClass} value={reason} onChange={e => setReason(e.target.value)} /></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={restock} onChange={e => setRestock(e.target.checked)} />Items are received and sellable — add back to stock</label>
      {!restock ? <p className="text-sm text-amber-900">Stock will not be increased. The original cost will be recorded as a returned-item loss expense.</p> : null}
      <ErrorText>{error}</ErrorText>
      <PrimaryButton disabled={pending || !Object.values(qty).some(q => q > 0)} onClick={save}>
        {pending ? "Saving…" : "Save return"}
      </PrimaryButton>
    </div>
  );
}
