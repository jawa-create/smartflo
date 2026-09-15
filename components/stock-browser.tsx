"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { money } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { Badge, Empty } from "@/components/ui";
import { FilterSearchInput } from "@/components/filter-search-input";

export type StockRow = {
  id: string;
  name: string;
  salePrice: number;
  unit: string;
  ownerSource: string | null;
  active: boolean;
  qty: number;
  nearestExpiry: string | null;
  expired: boolean;
};

export function StockBrowser({ products }: { products: StockRow[] }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return products;
    return products.filter((p) => p.name.toLowerCase().includes(needle));
  }, [q, products]);

  return (
    <>
      <FilterSearchInput
        value={q}
        onChange={setQ}
        placeholder="Search products"
        hint="Type a few letters to filter the list."
      />
      {products.length === 0 ? (
        <Empty title="No products" hint="Add a product with opening qty, or receive stock later." />
      ) : filtered.length === 0 ? (
        <p className="rounded-xl bg-white px-3 py-3 text-sm text-[var(--muted)] ring-1 ring-emerald-900/10">
          No product matches “{q.trim()}”
        </p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((p) => (
            <li key={p.id}>
              <Link href={`/stock/${p.id}`} className="list-row">
                <div>
                  <p className={`font-semibold ${p.active ? "" : "text-[var(--muted)]"}`}>{p.name}</p>
                  <p className="text-sm text-[var(--muted)]">
                    {money(p.salePrice)} / {p.unit}
                    {p.ownerSource && p.ownerSource !== "Company" ? ` · ${p.ownerSource}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{p.qty}</p>
                  {p.nearestExpiry ? (
                    <Badge tone={p.expired ? "bad" : "warn"}>
                      Exp {fmtDate(p.nearestExpiry)}
                    </Badge>
                  ) : (
                    <Badge>No stock</Badge>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
