import Link from "next/link";
import { todayRange, weekRange, monthRange } from "@/lib/dates";

export function DateFilter({
  from,
  to,
  action = "/",
}: {
  from: string;
  to: string;
  action?: string;
}) {
  const today = todayRange();
  const week = weekRange();
  const month = monthRange(0);
  const presets = [
    { href: `${action}?from=${today.from}&to=${today.to}`, label: "Today" },
    { href: `${action}?from=${week.from}&to=${week.to}`, label: "Week" },
    { href: `${action}?from=${month.from}&to=${month.to}`, label: "Month" },
  ];

  return (
    <div className="mb-4 space-y-2">
      <div className="flex gap-2">
        {presets.map((p) => (
          <Link
            key={p.label}
            href={p.href}
            className="flex-1 rounded-xl bg-white py-2 text-center text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10"
          >
            {p.label}
          </Link>
        ))}
      </div>
      <form action={action} className="grid grid-cols-[1fr_1fr_auto] gap-2">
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
        <button className="rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white">Go</button>
      </form>
    </div>
  );
}
