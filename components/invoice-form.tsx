"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createInvoice, checkInvoiceNumber } from "@/actions/invoices";
import { createCustomerQuick } from "@/actions/customers";
import { money, round2 } from "@/lib/money";
import { toInputDate } from "@/lib/dates";
import { ErrorText, PrimaryButton, SecondaryButton, fieldClass, Label } from "@/components/ui";
import { CityInput } from "@/components/city-input";
import { ORDER_SOURCES } from "@/lib/shipments";
import { loadDraft, clearDraft, useAutoSaveDraft } from "@/lib/use-invoice-draft";
import type { InvoiceDraft } from "@/lib/use-invoice-draft";

type Customer = {
  id: string;
  name: string;
  address?: string;
  balance: number;
  walkIn: boolean;
  lastInvoiceDate?: string | null;
  lastInvoiceNumber?: number | null;
};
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

export function InvoiceForm({
  warningDays,
  suggestedInvoiceNo = "",
  defaultDate,
}: {
  warningDays: number;
  suggestedInvoiceNo?: string;
  defaultDate?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [cq, setCq] = useState("");
  const [pq, setPq] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // ── Restore draft from sessionStorage on mount ──
  const [draft] = useState(() => loadDraft());
  const [customer, setCustomer] = useState<Customer | null>(draft?.customer ?? null);
  const [lines, setLines] = useState<Line[]>(draft?.lines ?? []);
  const [discount, setDiscount] = useState(draft?.discount ?? 0);
  const [payMode, setPayMode] = useState<"paid" | "partial" | "credit">(draft?.payMode ?? "paid");
  const [payAmount, setPayAmount] = useState(draft?.payAmount ?? 0);
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newSegment, setNewSegment] = useState<"new" | "old">("old");
  const [deliveryCharge, setDeliveryCharge] = useState(draft?.deliveryCharge ?? 0);
  const [invoiceNo, setInvoiceNo] = useState(suggestedInvoiceNo);
  const [numberWarning, setNumberWarning] = useState<string | null>(null);
  const [invoiceDate, setInvoiceDate] = useState(draft?.invoiceDate ?? defaultDate ?? toInputDate(new Date()));
  const [nowMs] = useState(() => Date.now());
  const [orderSource, setOrderSource] = useState(draft?.orderSource ?? "");
  const [parcelMode, setParcelMode] = useState<"none" | "cod">(draft?.parcelMode === "cod" ? "cod" : "none");
  const productSearchRef = useRef<HTMLInputElement>(null);

  const subtotal = useMemo(
    () => round2(lines.reduce((s, l) => s + (lineQty(l) - (l.freeQty || 0)) * l.unitPrice, 0)),
    [lines],
  );
  const total = round2(Math.max(0, subtotal - discount + deliveryCharge));

  // ── Auto-save draft to sessionStorage on every change ──
  const currentDraft: InvoiceDraft = useMemo(() => ({
    customer,
    lines,
    discount,
    payMode,
    payAmount,
    deliveryCharge,
    invoiceDate,
    orderSource,
    parcelMode,
    courier: "",
    codAmount: 0,
  }), [customer, lines, discount, payMode, payAmount, deliveryCharge, invoiceDate, orderSource, parcelMode]);
  useAutoSaveDraft(currentDraft);

  useEffect(() => {
    const ac = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?type=customers&q=${encodeURIComponent(cq)}`, {
          signal: ac.signal,
        });
        const data = await res.json();
        if (!ac.signal.aborted) setCustomers(Array.isArray(data) ? data : []);
      } catch {
        /* aborted or network */
      }
    }, 180);
    return () => {
      ac.abort();
      clearTimeout(t);
    };
  }, [cq]);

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
        /* aborted or network */
      }
    }, 180);
    return () => {
      ac.abort();
      clearTimeout(t);
    };
  }, [pq]);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!invoiceNo.trim()) {
        setNumberWarning(null);
        return;
      }
      const res = await checkInvoiceNumber(invoiceNo);
      setNumberWarning(res.ok ? null : (res.error ?? "Invoice number is not available"));
    }, 300);
    return () => clearTimeout(t);
  }, [invoiceNo]);

  const estimatedProfit = useMemo(() => {
    const gross = lines.reduce((s, l) => {
      const qty = lineQty(l);
      const paid = qty - (l.freeQty || 0);
      const revenue = paid * l.unitPrice;
      const cost = qty * l.product.defaultCost;
      return s + (revenue - cost);
    }, 0);
    return round2(gross - discount);
  }, [lines, discount]);
  const productRevenue = round2(subtotal - discount);
  const estimatedMargin = productRevenue > 0
    ? round2((estimatedProfit / productRevenue) * 100)
    : null;
  const payNow = useMemo(() => {
    if (parcelMode === "cod") return 0;
    if (payMode === "paid") return total;
    if (payMode === "credit") return 0;
    return round2(Math.min(total, Math.max(0, payAmount)));
  }, [payMode, payAmount, total, parcelMode]);
  const creditLeft = round2(Math.max(0, total - payNow));

  function addProduct(p: Product) {
    if (p.qty <= 0) {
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
      return [...prev, { product: p, qty: 1, freeQty: 0, unitPrice: p.salePrice }];
    });
    setPq("");
    // Keep typing — click on the result list would otherwise steal focus.
    requestAnimationFrame(() => productSearchRef.current?.focus());
  }

  function saveNewCustomer() {
    if (!newName.trim()) {
      setError("Customer name is required");
      return;
    }
    start(async () => {
      const res = await createCustomerQuick({
        name: newName,
        address: newAddress,
        segment: newSegment,
      });
      if (res.error || !res.customer) {
        setError(res.error ?? "Could not add customer");
        return;
      }
      setCustomer(res.customer);
      setAddingCustomer(false);
      setNewName("");
      setNewAddress("");
      setNewSegment("old");
      setCq("");
      setError(null);
    });
  }

  function save() {
    if (!customer) {
      setError("Pick a customer");
      return;
    }
    if (!lines.length) {
      setError("Add a product");
      return;
    }
    if (lines.some((l) => lineQty(l) < 1)) {
      setError("Each product needs a quantity of at least 1");
      return;
    }
    if (numberWarning) {
      setError(numberWarning);
      return;
    }
    if (parcelMode !== "cod") {
      if (payMode === "partial" && payNow <= 0) {
        setError("Enter amount received, or choose Credit");
        return;
      }
      if (payMode === "partial" && payNow >= total) {
        setError("Partial amount must be less than total — use Paid instead");
        return;
      }
    }
    start(async () => {
      const res = await createInvoice({
        customerId: customer.id,
        discount,
        deliveryCharge,
        payNow,
        method: "cash",
        number: invoiceNo.trim() || undefined,
        date: invoiceDate,
        orderSource,
        paymentCategory: parcelMode === "cod" ? "cod" : "shop",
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
      clearDraft();
      router.replace(`/invoices/${res.id}`);
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <Label>Customer</Label>
        {customer ? (
          <div className="flex items-center justify-between rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
            <div>
              <p className="font-semibold">
                {customer.name}
                {customer.walkIn ? (
                  <span className="ml-2 text-xs font-normal text-emerald-800">Walk-in</span>
                ) : null}
              </p>
              <p className="text-sm text-emerald-900/60">
                {customer.address || "No city"}
              </p>
              {customer.balance > 0 ? (
                <p className="text-sm text-amber-800">Pending {money(customer.balance)}</p>
              ) : null}
            </div>
            <button className="text-sm font-medium text-teal-800" onClick={() => setCustomer(null)}>
              Change
            </button>
          </div>
        ) : addingCustomer ? (
          <div className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
            <input
              className={fieldClass}
              placeholder="Customer name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoFocus
            />
            <CityInput
              placeholder="Start typing city"
              value={newAddress}
              onChange={setNewAddress}
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewSegment("old")}
                className={`rounded-xl py-2.5 text-sm font-semibold ${
                  newSegment === "old"
                    ? "bg-teal-700 text-white"
                    : "bg-emerald-50 text-teal-900 ring-1 ring-emerald-900/10"
                }`}
              >
                Old customer
              </button>
              <button
                type="button"
                onClick={() => setNewSegment("new")}
                className={`rounded-xl py-2.5 text-sm font-semibold ${
                  newSegment === "new"
                    ? "bg-teal-700 text-white"
                    : "bg-emerald-50 text-teal-900 ring-1 ring-emerald-900/10"
                }`}
              >
                New customer
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <PrimaryButton type="button" disabled={pending} onClick={saveNewCustomer}>
                {pending ? "Saving…" : "Save & use"}
              </PrimaryButton>
              <SecondaryButton
                type="button"
                onClick={() => {
                  setAddingCustomer(false);
                  setNewSegment("old");
                  setError(null);
                }}
              >
                Cancel
              </SecondaryButton>
            </div>
          </div>
        ) : (
          <>
            <input
              className={fieldClass}
              placeholder="Type name or city"
              value={cq}
              onChange={(e) => setCq(e.target.value)}
            />
            <ul className="mt-2 max-h-64 overflow-y-auto rounded-xl bg-white ring-1 ring-emerald-900/10">
              {customers.map((c) => (
                <li key={c.id} className="border-b border-emerald-900/5 last:border-0">
                  <button
                    className="flex w-full items-start justify-between gap-2 px-3 py-3 text-left"
                    onClick={() => setCustomer(c)}
                  >
                    <span>
                      <span className="font-medium">{c.name}</span>
                      {c.walkIn ? (
                        <span className="ml-2 text-xs text-emerald-800">Walk-in</span>
                      ) : null}
                      <span className="block text-xs text-emerald-900/55">
                        {c.address || "No city"}
                      </span>
                      {c.lastInvoiceDate ? (
                        <span className="block text-xs text-emerald-900/45">
                          Last bill {String(c.lastInvoiceDate).slice(0, 10)}
                          {c.lastInvoiceNumber ? ` · #${c.lastInvoiceNumber}` : ""}
                        </span>
                      ) : !c.walkIn ? (
                        <span className="block text-xs text-emerald-900/45">No invoices yet</span>
                      ) : null}
                    </span>
                    {c.balance > 0 ? (
                      <span className="shrink-0 text-sm text-amber-800">{money(c.balance)}</span>
                    ) : null}
                  </button>
                </li>
              ))}
              {cq.trim() && customers.length === 0 ? (
                <li className="px-3 py-3 text-sm text-emerald-900/60">No match — add a new customer</li>
              ) : null}
              {!cq.trim() ? (
                <li className="px-3 py-2 text-xs text-emerald-900/50">
                  Type to search a customer, or add a new one.
                </li>
              ) : null}
            </ul>
            <button
              type="button"
              className="mt-2 w-full rounded-xl bg-white py-3 font-semibold text-teal-800 ring-1 ring-emerald-900/10"
              onClick={() => {
                setAddingCustomer(true);
                setNewName(cq);
                setError(null);
              }}
            >
              + Add new customer
            </button>
          </>
        )}
      </div>

      <div>
        <Label>Add product</Label>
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
              products.map((p) => (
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
                        Stock {p.qty} · Cost {money(p.defaultCost)} · Sale {money(p.salePrice)}
                      </span>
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

      <ul className="space-y-2">
        {lines.map((l, idx) => {
          const warn =
            l.product.nearestExpiry &&
            (new Date(l.product.nearestExpiry).getTime() - nowMs) / 86400000 <=
              warningDays;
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
                  <p className={`${fieldClass} flex items-center bg-emerald-50/80 font-semibold tabular-nums`}>
                    {money(round2((lineQty(l) - l.freeQty) * l.unitPrice))}
                  </p>
                </div>
              </div>
              {l.freeQty > 0 ? (
                <p className="mt-1 text-xs text-teal-800">
                  {lineQty(l) - l.freeQty} paid + {l.freeQty} free ={" "}
                  {money((lineQty(l) - l.freeQty) * l.unitPrice)}
                </p>
              ) : null}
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
        <div className="mt-3">
          <Label>Invoice number</Label>
        </div>
        <input
          className={fieldClass}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="Next number"
          value={invoiceNo}
          onChange={(e) => {
            setInvoiceNo(e.target.value.replace(/\D/g, ""));
            setError(null);
          }}
        />
        {numberWarning ? (
          <p className="mt-1 text-sm font-medium text-amber-800">{numberWarning}</p>
        ) : null}
        <div className="mt-3">
          <Label>Discount</Label>
        </div>
        <input
          className={fieldClass}
          type="number"
          min={0}
          step={1}
          value={discount}
          onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
        />
        <div className="mt-3">
          <Label>Delivery charge (optional)</Label>
        </div>
        <input
          className={fieldClass}
          type="number"
          min={0}
          step={1}
          value={deliveryCharge}
          onChange={(e) => setDeliveryCharge(Math.max(0, Number(e.target.value) || 0))}
        />
        <div className="mt-3 flex justify-between text-lg font-bold">
          <span>Total</span>
          <span>{money(total)}</span>
        </div>
        {lines.length > 0 ? (
          <div className="mt-1 space-y-1 text-sm text-emerald-900/55">
            <p className="flex justify-between gap-3">
              <span>Profit (est.)</span>
              <span className="tabular-nums">{money(estimatedProfit)}</span>
            </p>
            <p className="flex justify-between gap-3">
              <span>Profit margin (est.)</span>
              <span
                className="tabular-nums"
              >
                {estimatedMargin === null ? "—" : `${estimatedMargin.toLocaleString("en-PK", { maximumFractionDigits: 2 })}%`}
              </span>
            </p>
          </div>
        ) : null}
      </div>

      <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
        <Label>Order source (optional)</Label>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setOrderSource("")}
            className={`rounded-xl px-2 py-3 text-sm font-semibold ${
              orderSource === "" ? "bg-teal-700 text-white" : "bg-emerald-50 text-teal-900 ring-1 ring-emerald-900/10"
            }`}
          >
            None
          </button>
          {ORDER_SOURCES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setOrderSource(s)}
              className={`rounded-xl px-2 py-3 text-sm font-semibold ${
                orderSource === s ? "bg-teal-700 text-white" : "bg-emerald-50 text-teal-900 ring-1 ring-emerald-900/10"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
        <Label>Invoice payment category</Label>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(
            [
              ["none", "Normal"],
              ["cod", "COD"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setParcelMode(id);
              }}
              className={`rounded-xl px-2 py-3 text-sm font-semibold ${
                parcelMode === id ? "bg-teal-700 text-white" : "bg-emerald-50 text-teal-900 ring-1 ring-emerald-900/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {parcelMode !== "cod" ? <div className="space-y-2">
        <Label>Payment</Label>
          <>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPayMode("paid");
                  setPayAmount(total);
                }}
                className={`rounded-xl px-2 py-3 text-sm font-semibold ${
                  payMode === "paid" ? "bg-teal-700 text-white" : "bg-white ring-1 ring-emerald-900/10"
                }`}
              >
                Paid
              </button>
              <button
                type="button"
                onClick={() => setPayMode("partial")}
                className={`rounded-xl px-2 py-3 text-sm font-semibold ${
                  payMode === "partial" ? "bg-teal-700 text-white" : "bg-white ring-1 ring-emerald-900/10"
                }`}
              >
                Partial
              </button>
              <button
                type="button"
                onClick={() => setPayMode("credit")}
                className={`rounded-xl px-2 py-3 text-sm font-semibold ${
                  payMode === "credit" ? "bg-teal-700 text-white" : "bg-white ring-1 ring-emerald-900/10"
                }`}
              >
                Credit
              </button>
            </div>
            {payMode === "partial" ? (
              <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
                <Label>Amount received now</Label>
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
                <p className="mt-2 text-sm text-amber-800">
                  Paying {money(payNow)} now · Credit {money(creditLeft)}
                </p>
              </div>
            ) : payMode === "paid" ? (
              <p className="text-sm text-emerald-800">Full amount {money(total)} received.</p>
            ) : (
              <p className="text-sm text-amber-800">Full amount {money(total)} on credit.</p>
            )}
          </>
      </div> : null}

      <ErrorText>{error}</ErrorText>
      <PrimaryButton disabled={pending || !!numberWarning} onClick={save}>
        {pending ? "Saving…" : "Save invoice"}
      </PrimaryButton>
      <SecondaryButton type="button" onClick={() => router.replace("/invoices")}>
        Cancel
      </SecondaryButton>
    </div>
  );
}
