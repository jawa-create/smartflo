"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { money } from "@/lib/money";
import { Badge, Empty } from "@/components/ui";
import { FilterSearchInput } from "@/components/filter-search-input";

export type InvoiceRow = {
  id: string;
  numberLabel: string;
  number: number;
  customerName: string;
  customerCity: string;
  date: string;
  dateLabel: string;
  total: number;
  status: string;
  statusLabel: string;
};

const PAY_OPTIONS = [
  { value: "all", label: "All" },
  { value: "credit", label: "Credit" },
  { value: "cod", label: "COD" },
  { value: "paid", label: "Paid" },
  { value: "returned", label: "Returned" },
] as const;

export function InvoiceBrowser({
  invoices,
  from,
  to,
  payFilter,
}: {
  invoices: InvoiceRow[];
  from: string;
  to: string;
  payFilter: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState("");

  // Local text search on top of server-filtered results
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return invoices;
    const asNum = Number(needle.replace(/^0+/, "") || needle);
    const hasNum = Number.isFinite(asNum) && needle !== "";
    return invoices.filter((inv) => {
      if (inv.customerName.toLowerCase().includes(needle)) return true;
      if (inv.customerCity.toLowerCase().includes(needle)) return true;
      if (inv.numberLabel.toLowerCase().includes(needle)) return true;
      if (hasNum && inv.number === asNum) return true;
      if (String(inv.number).includes(needle.replace(/^0+/, "") || needle)) return true;
      return false;
    });
  }, [q, invoices]);

  // Build URL with filters
  function buildUrl(overrides: { from?: string; to?: string; pay?: string }) {
    const p = new URLSearchParams();
    const f = overrides.from ?? from;
    const t = overrides.to ?? to;
    const payment = overrides.pay ?? payFilter;
    if (f) p.set("from", f);
    if (t) p.set("to", t);
    if (payment && payment !== "all") p.set("pay", payment);
    const qs = p.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  // Month navigation
  function monthOffset(offset: number) {
    const base = from ? new Date(from + "T00:00:00") : new Date();
    const m = new Date(base.getFullYear(), base.getMonth() + offset, 1);
    const end = new Date(m.getFullYear(), m.getMonth() + 1, 0);
    const fmt = (d: Date) => {
      const y = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${y}-${mm}-${dd}`;
    };
    return { from: fmt(m), to: fmt(end) };
  }

  const displayMonth = from
    ? new Date(from + "T00:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : "This month";

  // Totals summary
  const totalAmount = filtered.reduce((s, inv) => s + inv.total, 0);

  return (
    <>
      {/* ── Date range: month navigation + custom picker ── */}
      <div className="mb-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              const prev = monthOffset(-1);
              router.push(buildUrl({ from: prev.from, to: prev.to }));
            }}
            className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10"
          >
            ← Prev
          </button>
          <span className="text-sm font-semibold text-emerald-950">{displayMonth}</span>
          <button
            type="button"
            onClick={() => {
              const next = monthOffset(1);
              router.push(buildUrl({ from: next.from, to: next.to }));
            }}
            className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10"
          >
            Next →
          </button>
        </div>

        {/* Custom date range picker */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            router.push(
              buildUrl({
                from: fd.get("from") as string,
                to: fd.get("to") as string,
              }),
            );
          }}
          className="grid grid-cols-[1fr_1fr_auto] gap-2"
        >
          <input
            type="date"
            name="from"
            defaultValue={from}
            className="rounded-xl border border-emerald-900/15 bg-white px-2 py-2 text-sm"
          />
          <input
            type="date"
            name="to"
            defaultValue={to}
            className="rounded-xl border border-emerald-900/15 bg-white px-2 py-2 text-sm"
          />
          <button className="rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white">
            Go
          </button>
        </form>
      </div>

      {/* ── Payment type filter ── */}
      <div className="mb-3 grid grid-cols-4 gap-2">
        {PAY_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => router.push(buildUrl({ pay: opt.value }))}
            className={`rounded-xl px-2 py-2.5 text-sm font-semibold ${
              payFilter === opt.value
                ? "bg-teal-700 text-white"
                : "bg-white text-teal-900 ring-1 ring-emerald-900/10"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* ── Summary bar ── */}
      <div className="mb-3 flex items-center justify-between rounded-xl bg-emerald-50/80 px-3 py-2 ring-1 ring-emerald-900/5">
        <span className="text-sm text-emerald-900/70">
          {filtered.length} invoice{filtered.length !== 1 ? "s" : ""}
        </span>
        <span className="text-sm font-semibold tabular-nums text-emerald-950">
          {money(totalAmount)}
        </span>
      </div>

      {/* ── Text search ── */}
      <FilterSearchInput
        value={q}
        onChange={setQ}
        placeholder="Search customer, city, or invoice number"
        hint="Type to filter instantly. List is newest invoice number first."
      />

      {/* ── Invoice list ── */}
      {invoices.length === 0 ? (
        <Empty title="No invoices found" hint="Try a different date range or filter." />
      ) : filtered.length === 0 ? (
        <p className="rounded-xl bg-white px-3 py-3 text-sm text-[var(--muted)] ring-1 ring-emerald-900/10">
          No invoice matches &ldquo;{q.trim()}&rdquo;
        </p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((inv) => (
            <li key={inv.id}>
              <Link href={`/invoices/${inv.id}`} className="list-row">
                <div>
                  <p className="font-semibold">
                    #{inv.numberLabel} · {inv.customerName}
                  </p>
                  <p className="text-sm text-[var(--muted)]">
                    {inv.dateLabel}
                    {inv.customerCity ? ` · ${inv.customerCity}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{money(inv.total)}</p>
                  <Badge
                    tone={
                      inv.status === "paid" || inv.status === "returned"
                        ? "good"
                        : inv.status === "partial" || inv.status === "cod"
                          ? "warn"
                          : "bad"
                    }
                  >
                    {inv.statusLabel}
                  </Badge>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
