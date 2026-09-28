"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateInvoice } from "@/actions/invoices";
import { money, round2 } from "@/lib/money";
import { ErrorText, PrimaryButton, SecondaryButton, fieldClass, Label } from "@/components/ui";
import { ORDER_SOURCES } from "@/lib/shipments";

type Product = {
  id: string;
  name: string;
  unit: string;
  salePrice: number;
  defaultCost: number;
  qty: number;
  nearestExpiry: string | null;
};

type Line = { product: Product; qty: number | ""; freeQty: number; unitPrice: number };

function lineQty(l: Line) {
  return typeof l.qty === "number" ? l.qty : 0;
}

export function EditInvoiceForm({
  invoiceId,
  invoiceLabel,
  customerName,
  warningDays,
  initialDate,
  initialDiscount,
  initialDeliveryCharge,
  initialOrderSource,
  initialPaidAmount = 0,
  initialStatus = "unpaid",
  initialPaymentCategory = "shop",
  initialLines,
}: {
  invoiceId: string;
  invoiceLabel: string;
  customerName: string;
  warningDays: number;
  initialDate: string;
  initialDiscount: number;
  initialDeliveryCharge: number;
  initialOrderSource: string;
  initialPaidAmount?: number;
  initialStatus?: string;
  initialPaymentCategory?: string;
  initialLines: {
    productId: string;
    name: string;
    unit: string;
    salePrice: number;
    defaultCost: number;
    qty: number;
    freeQty: number;
    unitPrice: number;
    nearestExpiry: string | null;
    stockAvailable: number;
  }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [pq, setPq] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [lines, setLines] = useState<Line[]>(() =>
    initialLines.map((l) => ({
      product: {
        id: l.productId,
        name: l.name,
        unit: l.unit,
        salePrice: l.salePrice,
        defaultCost: l.defaultCost,
        qty: l.stockAvailable,
        nearestExpiry: l.nearestExpiry,
      },
      qty: l.qty,
      freeQty: l.freeQty,
      unitPrice: l.unitPrice,
    })),
  );
  const [discount, setDiscount] = useState(initialDiscount);
  const [deliveryCharge, setDeliveryCharge] = useState(initialDeliveryCharge);
  const [invoiceDate, setInvoiceDate] = useState(initialDate);
  const [orderSource, setOrderSource] = useState(initialOrderSource);
  const [payMode, setPayMode] = useState<"paid" | "partial" | "credit" | "cod">(() => {
    if (initialPaymentCategory !== "shop" || initialStatus === "cod") return "cod";
    if (initialStatus === "paid") return "paid";
    if (initialStatus === "partial" || initialPaidAmount > 0) return "partial";
    return "credit";
  });
  const [payAmount, setPayAmount] = useState(initialPaidAmount);
  const [nowMs] = useState(() => Date.now());
  const productSearchRef = useRef<HTMLInputElement>(null);

  /** Qty already on this draft — counts as available when searching stock. */
  const reservedByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of lines) {
      map.set(l.product.id, (map.get(l.product.id) ?? 0) + lineQty(l));
    }
    return map;
  }, [lines]);

  useEffect(() => {
    const ac = new AbortController();
    const t = setTimeout(async () => {
      if (!pq.trim()) {
        setProducts([]);
        return;
      }
      try {
        const res = await fetch(`/api/search?type=products&q=${encodeURIComponent(pq)}`, {
          signal: ac.signal,
        });
        const data = await res.json();
        if (!ac.signal.aborted) setProducts(Array.isArray(data) ? data : []);
      } catch {
        /* aborted or network */
      }
    }, 180);
    return () => {
      ac.abort();
      clearTimeout(t);
    };
  }, [pq]);

  const subtotal = useMemo(
    () =>
      round2(lines.reduce((s, l) => s + (lineQty(l) - (l.freeQty || 0)) * l.unitPrice, 0)),
    [lines],
  );
  const total = round2(Math.max(0, subtotal - discount + deliveryCharge));

  function availableStock(p: Product) {
    return p.qty + (reservedByProduct.get(p.id) ?? 0);
  }

  function addProduct(p: Product) {
    const avail = availableStock(p);
    if (avail <= 0) {
      setError(`${p.name} is out of stock`);
      return;
    }
    setError(null);
    setLines((prev) => {
      const i = prev.findIndex((l) => l.product.id === p.id);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], qty: lineQty(next[i]) + 1 };
        return next;
      }
      return [
        ...prev,
        {
          product: { ...p, qty: avail },
          qty: 1,
          freeQty: 0,
          unitPrice: p.salePrice,
        },
      ];
    });
    setPq("");
    requestAnimationFrame(() => productSearchRef.current?.focus());
  }

  function save() {
    if (!lines.length) {
      setError("Add a product");
      return;
    }
    if (lines.some((l) => lineQty(l) < 1)) {
      setError("Each product needs a quantity of at least 1");
      return;
    }
    if (payMode === "partial" && (payAmount <= 0 || payAmount >= total)) {
      if (payAmount <= 0) {
        setError("Enter amount received for partial payment, or pick Credit");
        return;
      }
      if (payAmount >= total) {
        setError("Partial amount must be less than total — choose Paid instead");
        return;
      }
    }
    start(async () => {
      const res = await updateInvoice({
        invoiceId,
        discount,
        deliveryCharge,
        date: invoiceDate,
        orderSource,
        payMode,
        payAmount: payMode === "paid" ? total : payMode === "credit" || payMode === "cod" ? 0 : payAmount,
        lines: lines.map((l) => ({
          productId: l.product.id,
          qty: lineQty(l),
          freeQty: Math.min(l.freeQty, lineQty(l)),
          unitPrice: l.unitPrice,
        })),
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      router.replace(`/invoices/${invoiceId}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
        <p className="text-sm text-emerald-900/60">Customer</p>
        <p className="font-semibold">{customerName}</p>
        <p className="text-sm text-emerald-900/60">Invoice {invoiceLabel}</p>
      </div>

      <div>
        <Label>Add or change product</Label>
        <input
          ref={productSearchRef}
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
              products.map((p) => {
                const avail = availableStock(p);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between px-3 py-3 text-left"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => addProduct(p)}
                    >
                      <span>
                        {p.name}
                        <span className="block text-xs text-emerald-900/55">
                          Stock {avail} · Sale {money(p.salePrice)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-emerald-900/50">
            Remove the wrong item below, then search to add the right one.
          </p>
        )}
      </div>

      <ul className="space-y-2">
        {lines.map((l, idx) => {
          const warn =
            l.product.nearestExpiry &&
            (new Date(l.product.nearestExpiry).getTime() - nowMs) / 86400000 <= warningDays;
          return (
            <li key={l.product.id} className="rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
              <div className="flex justify-between gap-2">
                <p className="font-medium">
                  <span className="mr-2 inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-teal-700 px-1.5 text-xs font-bold text-white">
                    {idx + 1}
                  </span>
                  {l.product.name}
                </p>
                <button
                  className="text-sm text-red-700"
                  onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                >
                  Remove
                </button>
              </div>
              {warn ? (
                <p className="text-xs text-amber-800">Near expiry</p>
              ) : null}
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div>
                  <p className="mb-1 text-xs text-emerald-900/60">Qty</p>
                  <input
                    className={`${fieldClass} with-spinners`}
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={l.qty}
                    onChange={(e) => {
                      const next = [...lines];
                      const raw = e.target.value;
                      if (raw === "") {
                        next[idx] = { ...l, qty: "", freeQty: 0 };
                      } else {
                        const qty = Math.max(0, Math.round(Number(raw) || 0));
                        next[idx] = {
                          ...l,
                          qty,
                          freeQty: Math.min(l.freeQty, qty),
                        };
                      }
                      setLines(next);
                    }}
                  />
                </div>
                <div>
                  <p className="mb-1 text-xs text-emerald-900/60">Free</p>
                  <input
                    className={`${fieldClass} with-spinners`}
                    type="number"
                    min={0}
                    max={lineQty(l) || undefined}
                    step={1}
                    value={l.freeQty}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = {
                        ...l,
                        freeQty: Math.min(
                          lineQty(l),
                          Math.max(0, Math.round(Number(e.target.value) || 0)),
                        ),
                      };
                      setLines(next);
                    }}
                  />
                </div>
                <div>
                  <p className="mb-1 text-xs text-emerald-900/60">Price</p>
                  <input
                    className={fieldClass}
                    type="number"
                    min={0}
                    step={1}
                    value={l.unitPrice}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = { ...l, unitPrice: Math.max(0, Number(e.target.value) || 0) };
                      setLines(next);
                    }}
                  />
                </div>
                <div>
                  <p className="mb-1 text-xs text-emerald-900/60">Total</p>
                  <p
                    className={`${fieldClass} flex items-center bg-emerald-50/80 font-semibold tabular-nums`}
                  >
                    {money(round2((lineQty(l) - l.freeQty) * l.unitPrice))}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
        <Label>Invoice date</Label>
        <input
          className={fieldClass}
          type="date"
          value={invoiceDate}
          onChange={(e) => setInvoiceDate(e.target.value)}
          required
        />
      </div>

      <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
        <Label>Order source</Label>
        <select
          className={fieldClass}
          value={orderSource}
          onChange={(e) => setOrderSource(e.target.value)}
        >
          <option value="">None</option>
          {ORDER_SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label>Discount</Label>
          <input
            className={fieldClass}
            type="number"
            min={0}
            step={1}
            value={discount}
            onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
          />
        </div>
        <div>
          <Label>Delivery</Label>
          <input
            className={fieldClass}
            type="number"
            min={0}
            step={1}
            value={deliveryCharge}
            onChange={(e) => setDeliveryCharge(Math.max(0, Number(e.target.value) || 0))}
          />
        </div>
      </div>

      <div className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
        <Label>Payment status / situation</Label>
        <div className="grid grid-cols-2 gap-2">
          <button disabled={initialPaymentCategory !== "shop" || initialStatus === "cod"}
            type="button"
            onClick={() => {
              setPayMode("paid");
              setPayAmount(total);
            }}
            className={`rounded-xl px-2 py-3 text-sm font-semibold disabled:opacity-50 ${
              payMode === "paid" ? "bg-teal-700 text-white" : "bg-emerald-50 text-teal-900 ring-1 ring-emerald-900/10"
            }`}
          >
            Paid
          </button>
          <button
            type="button"
            disabled={initialPaymentCategory !== "shop" || initialStatus === "cod"}
            onClick={() => setPayMode("partial")}
            className={`rounded-xl px-2 py-3 text-sm font-semibold disabled:opacity-50 ${
              payMode === "partial" ? "bg-teal-700 text-white" : "bg-emerald-50 text-teal-900 ring-1 ring-emerald-900/10"
            }`}
          >
            Partial
          </button>
          <button
            type="button"
            disabled={initialPaymentCategory !== "shop" || initialStatus === "cod"}
            onClick={() => {
              setPayMode("credit");
              setPayAmount(0);
            }}
            className={`rounded-xl px-2 py-3 text-sm font-semibold disabled:opacity-50 ${
              payMode === "credit" ? "bg-teal-700 text-white" : "bg-emerald-50 text-teal-900 ring-1 ring-emerald-900/10"
            }`}
          >
            Credit
          </button>
          <button type="button" onClick={() => setPayMode("cod")} className={`rounded-xl px-2 py-3 text-sm font-semibold disabled:opacity-50 ${payMode === "cod" ? "bg-teal-700 text-white" : "bg-emerald-50 text-teal-900 ring-1 ring-emerald-900/10"}`}>COD</button>
        </div>
        {payMode === "partial" ? (
          <div className="mt-2 space-y-1">
            <p className="text-xs text-emerald-900/60">Amount received now</p>
            <input
              className={fieldClass}
              type="number"
              min={0}
              max={total}
              step={1}
              value={payAmount || ""}
              placeholder="0"
              onChange={(e) => setPayAmount(Math.max(0, Number(e.target.value) || 0))}
            />
            <p className="text-xs text-amber-800">
              Paid {money(Math.min(total, payAmount))} · Pending balance {money(Math.max(0, total - payAmount))}
            </p>
          </div>
        ) : payMode === "cod" ? null : payMode === "paid" ? (
          <p className="mt-1 text-xs text-emerald-800">Marked as Paid — full amount {money(total)} received.</p>
        ) : (
          <p className="mt-1 text-xs text-amber-800">Marked as Credit — full amount {money(total)} pending on customer account.</p>
        )}
      </div>

      <div className="rounded-xl bg-teal-700 p-4 text-white">
        <div className="flex justify-between text-sm opacity-90">
          <span>Subtotal</span>
          <span>{money(subtotal)}</span>
        </div>
        <div className="mt-2 flex justify-between text-xl font-bold">
          <span>Total</span>
          <span>{money(total)}</span>
        </div>
      </div>

      <ErrorText>{error}</ErrorText>

      <div className="grid grid-cols-2 gap-2">
        <PrimaryButton type="button" disabled={pending} onClick={save}>
          {pending ? "Saving…" : "Save changes"}
        </PrimaryButton>
        <SecondaryButton type="button" onClick={() => router.replace(`/invoices/${invoiceId}`)}>
          Cancel
        </SecondaryButton>
      </div>
    </div>
  );
}
