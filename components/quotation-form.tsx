"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import {
  createQuotation,
  updateQuotation,
  type QuotationLineInput,
} from "@/actions/quotations";
import { Card, Label, fieldClass, PrimaryButton, ErrorText } from "@/components/ui";
import { toInputDate } from "@/lib/dates";

type LineRow = QuotationLineInput & { key: number };

let nextKey = 1;
function blankLine(): LineRow {
  return { key: nextKey++, name: "", qty: 1, unitPrice: 0, complimentary: false };
}

export type QuotationFormProps = {
  mode: "create" | "edit";
  quotationId?: string;
  suggestedNumber: string;
  numberDigits?: number;
  initial?: {
    customerName: string;
    date: string;
    number: number;
    numberLabel?: string;
    lines: QuotationLineInput[];
    discount: number;
    deliveryCharge: number;
    notes: string;
  };
};

export function QuotationForm({
  mode,
  quotationId,
  suggestedNumber,
  initial,
}: QuotationFormProps) {
  const router = useRouter();
  const [customerName, setCustomerName] = useState(initial?.customerName ?? "");
  const [date, setDate] = useState(initial?.date ?? toInputDate(new Date()));
  const [invoiceNo, setInvoiceNo] = useState(
    initial?.numberLabel ?? suggestedNumber,
  );
  const [lines, setLines] = useState<LineRow[]>(() => {
    if (initial?.lines.length) {
      return initial.lines.map((l) => ({
        ...l,
        complimentary: !!l.complimentary,
        key: nextKey++,
      }));
    }
    return [blankLine()];
  });
  const [discount, setDiscount] = useState(initial?.discount ?? 0);
  const [deliveryCharge, setDeliveryCharge] = useState(initial?.deliveryCharge ?? 0);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const subtotal = lines.reduce(
    (s, l) => (l.complimentary ? s : s + l.qty * l.unitPrice),
    0,
  );
  const total = Math.max(0, subtotal - discount + deliveryCharge);

  function updateLine(key: number, patch: Partial<LineRow>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function removeLine(key: number) {
    setLines((prev) => {
      const next = prev.filter((l) => l.key !== key);
      return next.length ? next : [blankLine()];
    });
  }

  function handleSubmit() {
    setError(null);
    if (!customerName.trim()) {
      setError("Customer name is required");
      return;
    }
    const validLines = lines.filter((l) => l.name.trim());
    if (!validLines.length) {
      setError("Add at least one item");
      return;
    }
    const data = {
      customerName,
      date,
      number: invoiceNo.trim(),
      lines: validLines.map(({ name, qty, unitPrice, complimentary }) => ({
        name,
        qty,
        unitPrice,
        complimentary: !!complimentary,
      })),
      discount,
      deliveryCharge,
      notes,
    };

    startTransition(async () => {
      const res =
        mode === "edit" && quotationId
          ? await updateQuotation(quotationId, data)
          : await createQuotation(data);
      if (res?.error) {
        setError(res.error);
        return;
      }
      if (res && "id" in res && res.id) {
        router.replace(`/quotations/${res.id}`);
        router.refresh();
      }
    });
  }

  const fmt = (n: number) =>
    n.toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="mb-3 text-base font-semibold text-emerald-950">Customer</h2>
        <div className="space-y-3">
          <div>
            <Label>Name *</Label>
            <input
              className={fieldClass}
              placeholder="Customer name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Invoice #</Label>
              <input
                className={fieldClass}
                inputMode="numeric"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
              />
              <p className="mt-1 text-xs text-emerald-900/50">
                Auto {suggestedNumber} — change if you need another number
              </p>
            </div>
            <div>
              <Label>Date</Label>
              <input
                type="date"
                className={fieldClass}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-base font-semibold text-emerald-950">Items</h2>
        <div className="space-y-3">
          {lines.map((line, idx) => (
            <div
              key={line.key}
              className={`rounded-xl p-3 ring-1 ${
                line.complimentary
                  ? "bg-amber-50/80 ring-amber-200"
                  : "bg-emerald-50/60 ring-emerald-900/10"
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-900/50">#{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeLine(line.key)}
                  className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <input
                className={`${fieldClass} mb-2`}
                placeholder="Product / service name"
                value={line.name}
                onChange={(e) => updateLine(line.key, { name: e.target.value })}
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs text-emerald-900/50">Price</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    className={fieldClass}
                    value={line.unitPrice || ""}
                    onChange={(e) =>
                      updateLine(line.key, { unitPrice: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div>
                  <label className="text-xs text-emerald-900/50">Qty</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    className={fieldClass}
                    value={line.qty || ""}
                    onChange={(e) =>
                      updateLine(line.key, { qty: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div>
                  <label className="text-xs text-emerald-900/50">Amount</label>
                  <div className="flex h-[50px] items-center rounded-xl border border-emerald-900/15 bg-emerald-50/80 px-3 text-base font-medium text-emerald-950">
                    {line.complimentary ? "Free" : fmt(line.qty * line.unitPrice)}
                  </div>
                </div>
              </div>
              <label className="mt-2 flex items-center gap-2 text-sm text-emerald-950">
                <input
                  type="checkbox"
                  checked={!!line.complimentary}
                  onChange={(e) =>
                    updateLine(line.key, { complimentary: e.target.checked })
                  }
                />
                Complimentary (show cost, not in total)
              </label>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setLines((prev) => [...prev, blankLine()])}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-teal-600/30 py-3 text-sm font-semibold text-teal-700"
        >
          <Plus size={16} /> Add item
        </button>
      </Card>

      <Card>
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-emerald-900/70">Subtotal (paid items)</span>
            <span className="font-semibold">{fmt(subtotal)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Discount</Label>
              <input
                type="number"
                min={0}
                step="any"
                className={fieldClass}
                value={discount || ""}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <Label>Delivery</Label>
              <input
                type="number"
                min={0}
                step="any"
                className={fieldClass}
                value={deliveryCharge || ""}
                onChange={(e) => setDeliveryCharge(Number(e.target.value) || 0)}
              />
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-teal-50 px-4 py-3 ring-1 ring-teal-200">
            <span className="font-bold text-teal-800">Total</span>
            <span className="text-lg font-bold text-teal-800">Rs {fmt(total)}</span>
          </div>
        </div>
      </Card>

      <Card>
        <Label>Notes (optional)</Label>
        <textarea
          rows={2}
          className={fieldClass}
          placeholder="Payment info, bank details, etc."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Card>

      <ErrorText>{error}</ErrorText>

      <div className="sticky bottom-20 z-10 rounded-2xl bg-white/90 p-3 shadow-lg backdrop-blur ring-1 ring-emerald-900/5">
        <PrimaryButton disabled={pending} onClick={handleSubmit}>
          {pending ? "Saving…" : mode === "edit" ? "Update invoice" : "Save invoice"}
        </PrimaryButton>
      </div>
    </div>
  );
}
