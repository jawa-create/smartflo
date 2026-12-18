"use client";

import Link from "next/link";
import { useState } from "react";
import { money, moneyClass } from "@/lib/money";

const INITIAL = 10;
const STEP = 20;

function ViewMore({ remaining, onClick }: { remaining: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 inline-flex w-full items-center justify-center rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10"
    >
      View more ({remaining} remaining)
    </button>
  );
}

export function ProductsBought({
  products,
}: {
  products: { name: string; qty: number; amount: number }[];
}) {
  const [visible, setVisible] = useState(INITIAL);
  if (!products.length) return <p className="text-sm text-emerald-900/60">None yet.</p>;
  const shown = products.slice(0, visible);
  const remaining = products.length - shown.length;
  return (
    <>
      <ul className="space-y-1 text-sm">
        {shown.map((product) => (
          <li key={product.name} className="flex justify-between">
            <span>
              {product.name} × {product.qty}
            </span>
            <span className={moneyClass}>{money(product.amount)}</span>
          </li>
        ))}
      </ul>
      {remaining > 0 ? (
        <ViewMore remaining={remaining} onClick={() => setVisible((value) => value + STEP)} />
      ) : null}
    </>
  );
}

export function CustomerInvoices({
  invoices,
}: {
  invoices: { id: string; number: string; date: string; amount: number; status: string }[];
}) {
  const [visible, setVisible] = useState(INITIAL);
  if (!invoices.length) return <p className="text-sm text-emerald-900/60">None yet.</p>;
  const shown = invoices.slice(0, visible);
  const remaining = invoices.length - shown.length;
  return (
    <>
      <ul className="space-y-2 text-sm">
        {shown.map((invoice) => (
          <li key={invoice.id} className="flex items-center justify-between gap-2">
            <Link href={`/invoices/${invoice.id}`} className="min-w-0 flex-1">
              <span>
                #{invoice.number} · {invoice.date}
              </span>
              <span className={`ml-2 ${moneyClass}`}>
                {money(invoice.amount)} · {invoice.status}
              </span>
            </Link>
            <Link
              href={`/invoices/${invoice.id}/edit`}
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold leading-none text-teal-900 ring-1 ring-emerald-900/10"
            >
              Edit
            </Link>
          </li>
        ))}
      </ul>
      {remaining > 0 ? (
        <ViewMore remaining={remaining} onClick={() => setVisible((value) => value + STEP)} />
      ) : null}
    </>
  );
}
