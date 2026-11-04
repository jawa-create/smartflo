"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createPurchase } from "@/actions/purchases";
import { ErrorText, Label, PrimaryButton, fieldClass } from "@/components/ui";

type Product = { id: string; name: string; defaultCost: number; salePrice: number; unit: string; qty: number };
type Line = {
  product: Product;
  qty: number;
  unitCost: number;
  salePrice: number;
  expiryDate: string;
};

export function PurchaseForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [pq, setPq] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [lines, setLines] = useState<Line[]>([]);

  useEffect(() => {
    const ac = new AbortController();
    const t = setTimeout(async () => {
      if (!pq.trim()) {
        setProducts([]);
        return;
      }
      try {
        const res = await fetch(`/api/search?type=products&q=${encodeURIComponent(pq.trim())}`, {
          signal: ac.signal,
        });
        const data = await res.json();
        if (!ac.signal.aborted) setProducts(Array.isArray(data) ? data : []);
      } catch {
        /* aborted */
      }
    }, 180);
    return () => {
      ac.abort();
      clearTimeout(t);
    };
  }, [pq]);

  function add(p: Product) {
    setLines((prev) => [
      ...prev,
      {
        product: p,
        qty: 1,
        unitCost: p.defaultCost,
        salePrice: p.salePrice,
        expiryDate: "",
      },
    ]);
    setPq("");
  }

  function save() {
    start(async () => {
      if (lines.some((l) => !l.expiryDate.trim())) {
        setError("Enter expiry date on every line");
        return;
      }
      const res = await createPurchase({
        lines: lines.map((l) => ({
          productId: l.product.id,
          qty: l.qty,
          unitCost: l.unitCost,
          salePrice: l.salePrice,
          expiryDate: l.expiryDate,
        })),
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      router.replace("/purchases");
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <Label>Add product</Label>
        <input
          className={fieldClass}
          placeholder="Search product"
          value={pq}
          onChange={(e) => setPq(e.target.value)}
        />
        {pq.trim() ? (
          <ul className="mt-2 max-h-64 overflow-y-auto rounded-xl bg-white ring-1 ring-emerald-900/10">
            {products.length === 0 ? (
              <li className="px-3 py-3 text-sm text-emerald-900/60">No product matches “{pq.trim()}”</li>
            ) : (
              products.map((p) => (
                <li key={p.id}>
                  <button className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left" onClick={() => add(p)}>
                    <span>{p.name}</span>
                    <span className="shrink-0 text-sm text-emerald-900/60">
                      {p.qty} {p.unit} in stock
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-emerald-900/50">No product selected.</p>
        )}
      </div>
      {lines.map((l, idx) => (
        <div key={idx} className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
          <div className="flex justify-between gap-3">
            <div>
              <p className="font-medium">{l.product.name}</p>
              <p className="text-xs text-emerald-900/60">
                Current stock: {l.product.qty} {l.product.unit}
              </p>
            </div>
            <button className="shrink-0 text-sm text-red-700" onClick={() => setLines(lines.filter((_, i) => i !== idx))}>
              Remove
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Qty</Label>
              <input
                className={fieldClass}
                type="number"
                value={l.qty}
                onChange={(e) => {
                  const n = [...lines];
                  n[idx] = { ...l, qty: Number(e.target.value) };
                  setLines(n);
                }}
              />
            </div>
            <div>
              <Label>Cost (this batch)</Label>
              <input
                className={fieldClass}
                type="number"
                value={l.unitCost}
                onChange={(e) => {
                  const n = [...lines];
                  n[idx] = { ...l, unitCost: Number(e.target.value) };
                  setLines(n);
                }}
              />
            </div>
            <div>
              <Label>Sale price</Label>
              <input
                className={fieldClass}
                type="number"
                value={l.salePrice}
                onChange={(e) => {
                  const n = [...lines];
                  n[idx] = { ...l, salePrice: Number(e.target.value) };
                  setLines(n);
                }}
              />
            </div>
            <div>
              <Label>Expiry (required)</Label>
              <input
                className={fieldClass}
                type="date"
                required
                value={l.expiryDate}
                onChange={(e) => {
                  const n = [...lines];
                  n[idx] = { ...l, expiryDate: e.target.value };
                  setLines(n);
                }}
              />
            </div>
          </div>
        </div>
      ))}
      <ErrorText>{error}</ErrorText>
      <PrimaryButton disabled={pending || !lines.length} onClick={save}>
        {pending ? "Saving…" : "Save stock in"}
      </PrimaryButton>
    </div>
  );
}
