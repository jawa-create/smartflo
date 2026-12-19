import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { getAnnualReports } from "@/lib/annual-reports";
import { moneyPlain } from "@/lib/money";

export const dynamic = "force-dynamic";

const QUICK_REPORTS = [
  { id: "sales", label: "Sales" },
  { id: "office", label: "Office" },
  { id: "household", label: "Home" },
  { id: "all", label: "All three" },
];

export default async function AnnualReportsPage({ searchParams }: { searchParams: Promise<{ year?: string; type?: string }> }) {
  const sp = await searchParams;
  const type = ["sales", "office", "household", "all"].includes(sp.type ?? "") ? sp.type! : "sales";
  const data = await getAnnualReports(sp.year ?? "", type);
  const quickYear = data.yearChoice === "all" ? String(new Date().getFullYear()) : data.yearChoice;
  return <div className="space-y-4">
    <PageHeader title="Monthly & Yearly Reports" subtitle="Saved history and app records from September 2026" />

    <section className="space-y-2">
      <p className="text-xs font-semibold text-emerald-900/60">Quick reports · {quickYear}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {QUICK_REPORTS.map((report) => {
          const active = type === report.id;
          return (
            <Link
              key={report.id}
              replace
              href={`/reports/annual?year=${quickYear}&type=${report.id}`}
              className={`rounded-xl px-3 py-2.5 text-center text-sm font-semibold ${
                active ? "bg-teal-700 text-white" : "bg-white text-teal-900 ring-1 ring-emerald-900/10"
              }`}
            >
              {report.label}
            </Link>
          );
        })}
      </div>
    </section>

    <form className="grid grid-cols-2 gap-2">
      <label className="text-sm">Year<select name="year" defaultValue={data.yearChoice} className="mt-1 w-full rounded-xl border bg-white p-3"><option value="all">All years</option>{data.years.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
      <label className="text-sm">Report<select name="type" defaultValue={type} className="mt-1 w-full rounded-xl border bg-white p-3"><option value="sales">Yearly Sales Report</option><option value="office">Office Expenses</option><option value="household">Home Expenses</option><option value="all">All three reports</option></select></label>
      <button className="col-span-2 rounded-xl bg-teal-700 py-3 font-semibold text-white">Show reports</button>
    </form>

    {data.sections.map((section, index) => <section key={index} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-emerald-900/5">
      <h2 className="font-semibold text-emerald-950">{section.title} · {section.year}</h2>
      <p className="mb-3 text-xs text-emerald-900/70">{section.note}</p>
      <div className="space-y-3">
        {(section.tables ?? [{ columns: section.columns, rows: section.rows }]).map((table, t) => {
          const compact = table.month != null && table.rows.length === 1 && table.columns[0] === "Month";
          const columns = compact ? table.columns.slice(1) : table.columns;
          const total = compact ? table.rows[0]?.values.at(-1) : undefined;
          return <div key={t}>
            {table.heading ? (
              <h3 className="flex items-center justify-between gap-3 border border-emerald-900/30 bg-teal-800 px-3 py-2 text-sm font-semibold text-white">
                <span>{table.heading}</span>
                {typeof total === "number" ? <span className="tabular-nums">{moneyPlain(total)}</span> : null}
              </h3>
            ) : null}
            <div className="flex items-center justify-end gap-1 pb-1 pt-0.5 text-[10px] font-semibold text-teal-800 md:hidden">
              Swipe to see more <ChevronRight size={13} aria-hidden="true" />
            </div>
            <div className="overflow-x-auto"><table className="w-full min-w-max border-collapse border border-emerald-900/30 text-right text-sm tabular-nums">
                <thead><tr className="bg-teal-800 text-white">{columns.map((c, i) => <th key={i} scope="col" className={`border border-emerald-400/40 px-3 py-2 ${!compact && i === 0 ? "sticky left-0 bg-teal-800 text-left" : ""}`}>{c}</th>)}</tr></thead>
                <tbody>{table.rows.map((row, i) => {
                  const tone = row.total ? "bg-emerald-50 font-semibold" : compact || i % 2 === 1 ? "bg-[#f4f9f6]" : "bg-white";
                  return <tr key={i} className={tone}>
                    {compact ? null : <th scope="row" className={`sticky left-0 border border-emerald-900/30 px-3 py-2 text-left ${tone}`}>{row.label}</th>}
                    {row.values.map((value, c) => <td key={c} className="whitespace-nowrap border border-emerald-900/30 px-3 py-2">{value == null ? "—" : typeof value === "number" ? `${moneyPlain(value)}${(compact ? columns[c] : columns[c + 1]) === "% Per" ? "%" : ""}` : value}</td>)}
                  </tr>;
                })}</tbody>
              </table></div>
          </div>;
        })}
      </div>
      {section.yearTotal != null ? <div className="mt-3 flex justify-between border border-emerald-900/30 bg-emerald-50 px-3 py-2 font-semibold"><span>Year total</span><span>{moneyPlain(section.yearTotal)}</span></div> : null}
    </section>)}
    <Link href="/reports" className="block text-center text-sm font-medium text-teal-800">Other reports</Link>
  </div>;
}
