import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
import { reportColumns } from "@/lib/report-values";
import { reportData } from "@/lib/reports";
import { formatReportRange, monthRange } from "@/lib/dates";
import { money } from "@/lib/money";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function PrintReportPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const type = sp.type ?? "sales";
  const range = monthRange(0);
  const from = sp.from ?? range.from;
  const to = sp.to ?? range.to;
  const data = await reportData(type, new Date(from), new Date(to));
  const keys = reportColumns(data.rows as Record<string, unknown>[]);
  const back = `/reports?type=${encodeURIComponent(type)}&from=${from}&to=${to}`;

  return (
    <div className="mx-auto min-h-dvh max-w-4xl bg-white px-4 py-6 text-black">
      <div className="no-print mb-4 space-y-3">
        <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
          <p className="font-semibold">How to print this report</p>
          <p className="mt-1">
            Press <strong>Cmd+P</strong> (Mac) or <strong>Ctrl+P</strong> (Windows). Prefer Chrome or
            Safari — avoid Print inside Cursor (it can close the app).
          </p>
        </div>
        <Link
          href={back}
          className="inline-flex rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-teal-900 ring-1 ring-emerald-900/10"
        >
          Back to reports
        </Link>
      </div>

      <PageHeader title={data.title} subtitle={formatReportRange(from, to)} />

      {data.summary.length > 0 ? (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {data.summary.map((s) => (
            <Card key={s.label} className="!shadow-none">
              <p className="text-sm text-slate-600">{s.label}</p>
              <p className="text-lg font-bold">
                {typeof s.value === "number" ? money(s.value) : s.value}
              </p>
            </Card>
          ))}
        </div>
      ) : null}

      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-black/20">
            {keys.map((k) => (
              <th key={k} className="px-2 py-2">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, i) => (
            <tr key={i} className="border-b border-black/10">
              {keys.map((k) => {
                const v = (row as Record<string, unknown>)[k];
                return (
                  <td key={k} className="px-2 py-1.5">
                    {typeof v === "number" &&
                    k !== "Number" &&
                    k !== "Invoice" &&
                    k !== "Qty" &&
                    k !== "Invoices" &&
                    k !== "Min" &&
                    k !== "Entries" &&
                    k !== "Customers"
                      ? money(v)
                      : String(v ?? "")}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {data.rows.length === 0 ? (
        <p className="p-6 text-center text-slate-500">Nothing in this range.</p>
      ) : null}
    </div>
  );
}
