"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordPayment } from "@/actions/payments";
import { ErrorText, Label, PrimaryButton, fieldClass } from "@/components/ui";
import { paymentDateInput } from "@/lib/payment-date";
import { money } from "@/lib/money";

export type PaymentCustomer = {
  id: string;
  name: string;
  balance: number;
  remainingOpening: number;
  openInvoices: { id: string; label: string; due: number; dateLabel: string }[];
};

export function PaymentForm({
  customers,
  presetCustomerId,
  lockedInvoiceId,
  presetAmount,
}: {
  customers: PaymentCustomer[];
  presetCustomerId?: string;
  /** When set (from invoice page), payment applies only to that bill */
  lockedInvoiceId?: string;
  presetAmount?: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState(presetCustomerId ?? customers[0]?.id ?? "");
  const selected = customers.find((c) => c.id === customerId) ?? customers[0];
  const [amountInput, setAmountInput] = useState(() => {
    const due = selected?.openInvoices.find((invoice) => invoice.id === lockedInvoiceId)?.due;
    if (due !== undefined && Number.isFinite(due) && due > 0) return String(due);
    if (presetAmount !== undefined && Number.isFinite(presetAmount) && presetAmount > 0) {
      return String(presetAmount);
    }
    return "";
  });
  const amount = Number(amountInput);
  const [date, setDate] = useState(() => paymentDateInput());
  /** overall = opening then oldest invoices; invoice = one bill */
  const [mode, setMode] = useState<"overall" | "invoice">(
    lockedInvoiceId ? "invoice" : "overall",
  );
  const [pickedInvoiceId, setPickedInvoiceId] = useState(
    lockedInvoiceId ?? selected?.openInvoices[0]?.id ?? "",
  );

  const invoiceId =
    mode === "invoice" ? lockedInvoiceId || pickedInvoiceId || undefined : undefined;

  const preview = useMemo(() => {
    if (!selected || amount <= 0) return [];
    let left = amount;
    const rows: { label: string; take: number }[] = [];
    if (mode === "overall") {
      if (selected.remainingOpening > 0.009 && left > 0.009) {
        const take = Math.min(selected.remainingOpening, left);
        rows.push({ label: "Opening (before September)", take });
        left = Math.round((left - take) * 100) / 100;
      }
      for (const inv of selected.openInvoices) {
        if (left <= 0.009) break;
        const take = Math.min(inv.due, left);
        if (take <= 0.009) continue;
        rows.push({ label: `${inv.label} · ${inv.dateLabel}`, take });
        left = Math.round((left - take) * 100) / 100;
      }
    } else {
      const inv =
        selected.openInvoices.find((i) => i.id === invoiceId) ??
        selected.openInvoices[0];
      if (inv) {
        const take = Math.min(inv.due, left);
        rows.push({ label: `${inv.label} · ${inv.dateLabel}`, take });
      }
    }
    return rows;
  }, [selected, amount, mode, invoiceId]);

  function onCustomerChange(id: string) {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    setAmountInput("");
    if (!lockedInvoiceId) {
      setPickedInvoiceId(c?.openInvoices[0]?.id ?? "");
    }
  }

  function save() {
    start(async () => {
      setError(null);
      try {
        const res = await recordPayment({
          customerId,
          amount,
          date,
          invoiceId: mode === "invoice" ? invoiceId : undefined,
        });
        if (res.error) {
          setError(res.error);
          return;
        }
        router.replace(presetCustomerId ? `/customers/${presetCustomerId}` : "/customers");
      } catch {
        setError("Could not save payment. Please try again.");
      }
    });
  }

  return (
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); save(); }}>
      {!presetCustomerId ? <div>
        <Label>Client</Label>
        <select
          className={fieldClass}
          aria-label="Client"
          value={customerId}
          required
          disabled={pending}
          onChange={(e) => onCustomerChange(e.target.value)}
        >
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} — pending {money(c.balance)}
            </option>
          ))}
        </select>
      </div> : null}

      {!lockedInvoiceId ? (
        <div>
          <Label>Apply payment to</Label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={mode === "overall"}
              onClick={() => setMode("overall")}
              className={`rounded-xl py-3 text-sm font-semibold ${
                mode === "overall"
                  ? "bg-teal-700 text-white"
                  : "bg-white text-teal-900 ring-1 ring-emerald-900/10"
              }`}
            >
              Client balance
            </button>
            <button
              type="button"
              aria-pressed={mode === "invoice"}
              onClick={() => setMode("invoice")}
              className={`rounded-xl py-3 text-sm font-semibold ${
                mode === "invoice"
                  ? "bg-teal-700 text-white"
                  : "bg-white text-teal-900 ring-1 ring-emerald-900/10"
              }`}
            >
              Specific invoice
            </button>
          </div>

        </div>
      ) : (
        <div><Label>Invoice</Label><p className="text-sm font-semibold text-emerald-950">{selected?.openInvoices.find(invoice => invoice.id === lockedInvoiceId)?.label}</p></div>
      )}

      {mode === "invoice" && !lockedInvoiceId ? (
        <div>
          <Label>Invoice</Label>
          <select
            className={fieldClass}
            aria-label="Invoice"
            value={pickedInvoiceId}
            onChange={(e) => setPickedInvoiceId(e.target.value)}
          >
            {(selected?.openInvoices ?? []).map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.label} · due {money(inv.due)}
              </option>
            ))}
          </select>
          {(selected?.openInvoices.length ?? 0) === 0 ? (
            <p className="mt-1 text-xs text-amber-800">No open shop invoices for this customer.</p>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-900/10">
        <p className="text-sm font-medium text-emerald-900/70">Total amount pending</p>
        <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-950" data-testid="total-amount-pending">
          {money(selected?.balance ?? 0)}
        </p>
      </div>

      <div>
        <Label>Amount received</Label>
        <input
          className={fieldClass}
          type="number"
          aria-label="Amount received"
          required
          min={0.01}
          step="0.01"
          value={amountInput}
          placeholder="Enter amount received"
          onChange={(e) => setAmountInput(e.target.value)}
        />
      </div>
      <div>
        <Label>Received on</Label>
        <input className={fieldClass} aria-label="Received on" type="date" required value={date} onChange={event => setDate(event.target.value)} />
      </div>

      {preview.length > 0 ? (
        <div className="rounded-2xl bg-emerald-50/80 p-3 text-sm ring-1 ring-emerald-900/10">
          <p className="mb-2 font-semibold text-emerald-950">Payment allocation</p>
          <ul className="space-y-1 text-emerald-900/80">
            {preview.map((r) => (
              <li key={r.label} className="flex justify-between gap-2">
                <span className="min-w-0 truncate">{r.label}</span>
                <span className="shrink-0 font-medium">{money(r.take)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <ErrorText>{error}</ErrorText>
      <PrimaryButton
        type="submit"
        disabled={pending || !customerId || !date || !Number.isFinite(amount) || amount <= 0 || (mode === "invoice" && !invoiceId)}
      >
        {pending ? "Saving…" : "Save payment"}
      </PrimaryButton>
    </form>
  );
}
