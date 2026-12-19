"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PURCHASE_MONTHS } from "@/lib/purchase-report";

/** Month/year changes replace the current history entry, so Back leaves the page. */
export function PurchaseFilters({
  year,
  month,
  years,
}: {
  year: number;
  month: string;
  years: number[];
}) {
  const router = useRouter();
  const [selectedYear, setSelectedYear] = useState(String(year));
  const [selectedMonth, setSelectedMonth] = useState(month);

  function show(event: React.FormEvent) {
    event.preventDefault();
    router.replace(`/purchases?year=${encodeURIComponent(selectedYear)}&month=${encodeURIComponent(selectedMonth)}`);
  }

  return (
    <form onSubmit={show} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <label className="text-sm font-medium">
        Year
        <select
          value={selectedYear}
          onChange={(event) => setSelectedYear(event.target.value)}
          className="mt-1 w-full rounded-xl border border-[#d8e6ed] bg-white p-3"
        >
          {years.map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium">
        Month
        <select
          value={selectedMonth}
          onChange={(event) => setSelectedMonth(event.target.value)}
          className="mt-1 w-full rounded-xl border border-[#d8e6ed] bg-white p-3"
        >
          <option value="all">All months</option>
          {PURCHASE_MONTHS.map((label, index) => (
            <option key={label} value={String(index + 1).padStart(2, "0")}>{label}</option>
          ))}
        </select>
      </label>
      <button className="col-span-2 inline-flex items-center justify-center rounded-xl bg-[#0f3146] px-5 py-3 font-semibold text-white sm:col-span-1 sm:self-end">
        Show report
      </button>
    </form>
  );
}
