import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Empty } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { addMonths, fmtDate, startOfDay } from "@/lib/dates";
import { money, round2 } from "@/lib/money";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";
import { invoiceReturnState } from "@/lib/return-accounting";

export const dynamic = "force-dynamic";

export default async function InactiveCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ pending?: string }>;
}) {
  const pendingOnly = (await searchParams).pending === "1";
  const today = startOfDay();
  const cutoff = startOfDay(addMonths(today, -2));

  const [customers, digits] = await Promise.all([
    prisma.customer.findMany({
      where: { active: true, walkIn: false },
      include: {
        invoices: {
          orderBy: { date: "desc" },
          take: 1,
          include: {
            salesReturns: true,
            lines: { include: { returnLines: true } },
          },
        },
      },
    }),
    getInvoiceNumberDigits(),
  ]);

  const allRows = customers
    .flatMap((customer) => {
      const last = customer.invoices[0];
      if (!last || last.date > cutoff) return [];
      const lastDate = startOfDay(last.date);
      return [
        {
          id: customer.id,
          name: customer.name,
          city: customer.address || "No city",
          lastDate,
          lastDateLabel: fmtDate(last.date),
          lastNumber: formatInvoiceNumber(last.number, digits),
          lastAmount: invoiceReturnState(last).netTotal,
          balance: customer.balance,
          days: Math.max(0, Math.floor((today.getTime() - lastDate.getTime()) / 86400000)),
        },
      ];
    })
    .sort((a, b) => a.lastDate.getTime() - b.lastDate.getTime());

  const rows = pendingOnly ? allRows.filter((row) => row.balance > 0.009) : allRows;
  const totalPending = round2(rows.reduce((sum, row) => sum + row.balance, 0));
  const oldestDays = rows[0]?.days ?? 0;
  const filterHref = pendingOnly ? "/inactive-customers" : "/inactive-customers?pending=1";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inactive Customers"
        action={
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-emerald-900/70 ring-1 ring-emerald-900/10">
            <CalendarDays size={13} aria-hidden="true" />
            {fmtDate(cutoff)}
          </span>
        }
      />

      <section className="overflow-hidden rounded-3xl brand-panel p-5 shadow-sm">
        <p className="text-sm font-medium text-[#d8e6ed]">
          {pendingOnly ? "Customers with pending" : "No purchase in 2 months"}
        </p>
        <p className="mt-2 text-4xl font-bold tracking-tight">{rows.length}</p>
        <p className="mt-1 text-xs text-[#b2ccd9]">
          Last invoice on or before {fmtDate(cutoff)}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/10 px-3 py-3">
            <p className="text-[10px] font-medium uppercase tracking-wide text-[#d8e6ed]">Oldest</p>
            <p className="mt-1 text-lg font-semibold">{rows.length ? `${oldestDays} days` : "—"}</p>
          </div>
          <Link
            href={filterHref}
            aria-pressed={pendingOnly}
            className={`rounded-xl px-3 py-3 transition ${
              pendingOnly ? "bg-white/20 ring-1 ring-white/30" : "bg-white/10"
            }`}
          >
            <p className="text-[10px] font-medium uppercase tracking-wide text-[#d8e6ed]">Total pending</p>
            <p className="mt-1 text-lg font-semibold">{money(totalPending)}</p>
            <p className="mt-0.5 text-[10px] font-medium text-[#d8e6ed]">
              {pendingOnly ? "Show all" : "Filter"}
            </p>
          </Link>
        </div>
      </section>

      {pendingOnly ? (
        <div className="flex items-center justify-between rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          <span>Showing customers with pending</span>
          <Link href="/inactive-customers" className="font-semibold underline underline-offset-2">
            Clear
          </Link>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <Empty title={pendingOnly ? "No customers with pending" : "No customers in this list"} />
      ) : (
        <div className="space-y-2">
          {rows.map((row, index) => (
            <Link
              key={row.id}
              href={`/customers/${row.id}`}
              className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-emerald-900/5 transition active:scale-[0.995]"
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-semibold tabular-nums text-teal-800 ring-1 ring-emerald-900/10">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-emerald-950">{row.name}</p>
                      <p className="text-xs text-[var(--muted)]">{row.city}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                      {row.days} days
                    </span>
                  </div>

                  <div className="mt-3 rounded-xl bg-emerald-50/60 px-3 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-wide text-emerald-900/50">
                          Last invoice
                        </p>
                        <p className="mt-1 text-sm font-semibold text-emerald-950">#{row.lastNumber}</p>
                        <p className="text-xs text-[var(--muted)]">{row.lastDateLabel}</p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold text-emerald-900/80">
                        {money(row.lastAmount)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between rounded-xl bg-emerald-50/60 px-3 py-2.5">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-emerald-900/50">
                      Pending
                    </p>
                    <p
                      className={`text-sm font-semibold ${
                        row.balance > 0 ? "text-amber-800" : "text-emerald-900/60"
                      }`}
                    >
                      {money(row.balance)}
                      {row.balance <= 0.009 ? (
                        <span className="ml-1 text-[10px] font-medium text-[var(--muted)]">Clear</span>
                      ) : null}
                    </p>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
