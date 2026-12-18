import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
import { reportColumns } from "@/lib/report-values";
import { reportData } from "@/lib/reports";
import { monthRange } from "@/lib/dates";
import { money, moneyClass } from "@/lib/money";
import { PrintButton } from "@/components/print-button";
import { ReportControls } from "@/components/report-controls";
import { getReportTypes } from "@/lib/report-types";
import Link from "next/link";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const type = sp.type ?? "sales";
  if (type === "credit") redirect("/pending-payments");
  const range = monthRange(0);
  const from = sp.from ?? range.from;
  const to = sp.to ?? range.to;
  const [data, reportTypes] = await Promise.all([
    reportData(type, new Date(from), new Date(to)),
    getReportTypes(),
  ]);
  const keys = reportColumns(data.rows as Record<string, unknown>[]);
  const paymentCustomerIds = "paymentCustomerIds" in data ? data.paymentCustomerIds : undefined;

  return (
    <div>
      <PageHeader
        title="Reports"
        subtitle={data.title}
        action={
          <PrintButton
            href={`/print/report?type=${encodeURIComponent(type)}&from=${from}&to=${to}`}
            label="Print view"
          />
        }
      />
      <Link href="/reports/annual" className="mb-4 block rounded-xl bg-teal-700 p-3 text-center font-semibold text-white">Monthly & Yearly Reports · PDF</Link>
      <ReportControls
        type={type}
        from={from}
        to={to}
        title={data.title}
        summary={data.summary}
        rows={data.rows as Record<string, unknown>[]}
        reportTypes={reportTypes}
      />

      {data.summary.length > 0 ? (
        <div className="mb-3 grid grid-cols-2 gap-2">
          {data.summary.map((s) => (
            <Card key={s.label}>
              <p className="text-sm text-emerald-900/60">{s.label}</p>
              <p className={`text-xl font-bold ${moneyClass}`}>
                {typeof s.value === "number" ? money(s.value) : s.value}
              </p>
            </Card>
          ))}
        </div>
      ) : null}


      <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-emerald-900/5">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead>
            <tr className="border-b border-emerald-900/10 text-emerald-900/60">
              {keys.map((k) => (
                <th key={k} className="px-3 py-2">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, i) => (
              <tr key={i} className="border-b border-emerald-900/5">
                {keys.map((k) => {
                  const v = (row as Record<string, unknown>)[k];
                  return (
                    <td key={k} className={`px-3 py-2 ${typeof v === "number" ? moneyClass : ""}`}>
                      {k === "Customer" && paymentCustomerIds?.[i] ? (
                        <Link
                          href={`/payments/new?customerId=${encodeURIComponent(paymentCustomerIds[i])}`}
                          className="inline-flex min-h-11 items-center font-semibold text-teal-800 underline decoration-teal-800/30 underline-offset-4 hover:decoration-teal-800 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                          aria-label={`Take payment from ${String(v ?? "customer")}`}
                        >
                          {String(v ?? "")}
                        </Link>
                      ) : typeof v === "number" &&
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
          <p className="p-6 text-center text-emerald-900/60">Nothing in this range.</p>
        ) : null}
      </div>
    </div>
  );
}
