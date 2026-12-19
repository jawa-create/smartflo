"use client";

import Link from "next/link";
import { useState } from "react";
import { money, moneyClass } from "@/lib/money";

export type SoldHistoryLine = {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  date: string;
  qty: number;
  freeQty: number;
  returned: number;
  amount: number;
};

const INITIAL = 10;
const STEP = 20;

/** Compact latest-sales list; the rest stays one tap away. */
export function SoldHistory({ lines }: { lines: SoldHistoryLine[] }) {
  const [visible, setVisible] = useState(INITIAL);
  if (!lines.length) {
    return <p className="text-sm text-emerald-900/60">No sales yet.</p>;
  }
  const shown = lines.slice(0, visible);
  const remaining = lines.length - shown.length;

  return (
    <>
      <ul className="space-y-2 text-sm">
        {shown.map((line) => {
          const free = line.freeQty > 0 ? ` +${line.freeQty} free` : "";
          return (
            <li key={line.id}>
              <Link
                href={`/invoices/${line.invoiceId}`}
                className="-mx-1 flex items-start justify-between gap-3 rounded-xl px-1 py-1.5 hover:bg-emerald-50/80"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-emerald-950">{line.customerName}</p>
                  <p className="mt-0.5 text-xs text-emerald-900/60">
                    {line.date} · #{line.invoiceNumber} · qty {line.qty}
                    {free}
                    {line.returned > 0 ? ` · returned ${line.returned}` : ""}
                  </p>
                </div>
                <span className={`shrink-0 font-semibold ${moneyClass}`}>{money(line.amount)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {remaining > 0 ? (
        <button
          type="button"
          onClick={() => setVisible((value) => value + STEP)}
          className="mt-3 inline-flex w-full items-center justify-center rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10"
        >
          View more ({remaining} remaining)
        </button>
      ) : null}
    </>
  );
}
