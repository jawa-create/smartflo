"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { money } from "@/lib/money";
import { Empty } from "@/components/ui";
import { FilterSearchInput } from "@/components/filter-search-input";

export type CustomerRow = {
  id: string;
  name: string;
  address: string;
  phone: string;
  balance: number;
  walkIn: boolean;
  lifecycle: "new" | "old";
};

export function CustomerBrowser({ customers }: { customers: CustomerRow[] }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(needle) ||
        c.address.toLowerCase().includes(needle) ||
        c.phone.toLowerCase().includes(needle),
    );
  }, [q, customers]);

  return (
    <>
      <FilterSearchInput
        value={q}
        onChange={setQ}
        placeholder="Search name, city, or phone"
      />
      {customers.length === 0 ? (
        <Empty title="No customers" />
      ) : filtered.length === 0 ? (
        <p className="rounded-xl bg-white px-3 py-3 text-sm text-[var(--muted)] ring-1 ring-emerald-900/10">
          No customer matches “{q.trim()}”
        </p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((c) => (
            <li key={c.id}>
              <Link href={`/customers/${c.id}`} className="list-row">
                <div>
                  <p className="font-semibold">
                    {c.name}
                  </p>
                  <p className="text-sm text-[var(--muted)]">
                    {[c.address || "No city", c.phone || "No phone"].join(" · ")}
                    {c.lifecycle === "new" ? " · New" : ""}
                  </p>
                </div>
                <p
                  className={`font-semibold ${c.balance > 0 ? "text-[#7a5416]" : "text-[var(--brand)]"}`}
                >
                  {money(c.balance)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
