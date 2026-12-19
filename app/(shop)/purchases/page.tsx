import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
import { PurchaseFilters } from "@/components/purchase-filters";
import { getPurchaseReport } from "@/lib/purchase-report-data";
import { monthKey } from "@/lib/report-periods";
import { money, moneyPlain, moneyClass } from "@/lib/money";
import { purchaseSupplierLabel } from "@/lib/purchases";

export const dynamic = "force-dynamic";
const qty = (value: number) => value.toLocaleString("en-PK", { maximumFractionDigits: 6 });
const date = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Karachi" });
const cell = "border-b border-r border-[#d8e6ed] px-3 py-3 text-right align-top whitespace-nowrap tabular-nums";
const firstCell = "sticky left-0 z-10 border-b border-r border-[#d8e6ed] bg-white px-3 py-3 text-left align-top font-medium";

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ year?: string; month?: string }> }) {
  const sp = await searchParams;
  const data = await getPurchaseReport(sp.year, sp.month ?? monthKey(new Date()).slice(5, 7));
  const months = data.month === "all" ? [...data.months].reverse() : data.months.filter((month) => month.month === data.month);
  return (
    <div className="space-y-4">
      <PageHeader title="Purchase / Stock In" action={
        <Link href="/purchases/new" className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#0f3146] px-4 py-3 text-center text-sm font-semibold text-white">Receive stock</Link>
      } />

      <section aria-label="Current stock value" className="overflow-hidden rounded-3xl brand-panel shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
          <h2 className="text-sm font-semibold text-[#d8e6ed]">Current stock</h2>
          <p className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#d8e6ed]">{data.stock.products} products on hand</p>
        </div>
        <div className="grid gap-5 p-5 sm:grid-cols-2 sm:gap-6 sm:p-6">
          <StockValue label="Purchase value" value={data.stock.costValue} />
          <div className="border-t border-white/15 pt-5 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0"><StockValue label="Sale value" value={data.stock.saleValue} /></div>
        </div>
      </section>

      <Card>
        <PurchaseFilters key={`${data.year}-${data.month}`} year={data.year} month={data.month} years={data.years} />
      </Card>

      <section aria-label="Purchase totals">
        <h2 className="mb-3 font-semibold text-[#0a2435]">Purchasing · {data.periodLabel}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="col-span-2 !bg-[#0f3146] !text-white"><p className="text-xs font-medium text-[#d8e6ed]">Purchases</p><p className={`mt-2 text-3xl font-bold tracking-tight ${moneyClass}`}>{money(data.summary.gross)}</p></Card>
          <Stat label="Products received" value={qty(data.summary.products)} />
          <Stat label="Qty received" value={qty(data.summary.qty)} />
        </div>
      </section>

      <TableSection id="monthly-purchasing" title="Monthly purchasing" headings={["Month", "Products", "Qty", "Purchases"]}>
        {months.map((month) => <tr key={month.key}>
          <th scope="row" className={firstCell}><Link replace href={`/purchases?year=${data.year}&month=${month.month}`} className="font-semibold text-[#0f3146]">{month.label} {data.year}</Link></th>
          <td className={cell}>{month.products}</td><td className={cell}>{qty(month.qty)}</td><td className={`${cell} font-semibold`}>{money(month.gross)}</td>
        </tr>)}
        {data.month === "all" ? <tr className="bg-[#eef4f7] font-semibold"><th scope="row" className={`${firstCell} !bg-[#eef4f7]`}>Year total</th><td className={cell}>{data.annual.products}</td><td className={cell}>{qty(data.annual.qty)}</td><td className={cell}>{money(data.annual.gross)}</td></tr> : null}
      </TableSection>

      <TableSection id="purchase-records" title="Purchase records" headings={["Date", "Product", "Qty", "Cost / unit", "Amount", "Batch / expiry"]} empty={data.entries.length === 0}>
        {data.entries.map((entry) => <tr key={entry.id}>
          <th scope="row" className={firstCell}><span className="block whitespace-nowrap">{date(entry.date)}</span><Link href={`/purchases/${entry.purchaseId}`} className="mt-1 inline-block text-xs font-semibold text-[#0f3146] underline underline-offset-4">#{entry.number}</Link>{purchaseSupplierLabel(entry.supplier) ? <span className="mt-1 block text-xs font-normal text-emerald-900/60">{entry.supplier}</span> : null}</th>
          <td className="min-w-48 max-w-72 border-b border-r border-[#d8e6ed] px-3 py-3 align-top"><Link href={`/stock/${entry.productId}`} className="font-medium text-[#0f3146]">{entry.product}</Link><span className="mt-1 block text-xs text-emerald-900/55">{entry.unit}</span></td>
          <td className={cell}>{qty(entry.qty)}</td><td className={cell}>{money(entry.unitCost)}</td><td className={`${cell} font-semibold`}>{money(entry.total)}</td><td className={cell}>{entry.batch || "—"}<span className="mt-1 block text-xs text-emerald-900/60">{date(entry.expiry)}</span></td>
        </tr>)}
        {data.entries.length > 0 ? <tr className="bg-[#eef4f7] font-semibold"><th scope="row" className={`${firstCell} !bg-[#eef4f7]`}>Total</th><td className={cell} /><td className={cell}>{qty(data.summary.qty)}</td><td className={cell} /><td className={cell}>{money(data.summary.gross)}</td><td className={cell} /></tr> : null}
      </TableSection>
    </div>
  );
}

function StockValue({ label, value }: { label: string; value: number }) {
  return <div><p className="text-xs font-medium text-[#d8e6ed]">{label}</p><p className={`mt-2 flex items-baseline gap-2 font-bold tracking-tight ${moneyClass}`}><span className="text-sm font-medium text-[#b2ccd9]">Rs</span><span className="text-[clamp(1.5rem,7vw,2.25rem)] leading-tight">{moneyPlain(value)}</span></p></div>;
}
function Stat({ label, value }: { label: string; value: string }) {
  return <Card><p className="text-xs font-medium text-[#51647e]">{label}</p><p className={`mt-2 text-3xl font-bold tracking-tight text-[#0a2435] ${moneyClass}`}>{value}</p></Card>;
}
function TableSection({ id, title, headings, children, empty = false }: { id: string; title: string; headings: string[]; children: ReactNode; empty?: boolean }) {
  return <section id={id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-[#d8e6ed]">
    <h2 className="p-4 font-semibold text-[#0a2435]">{title}</h2>
    {empty ? <p className="px-4 pb-4 text-sm text-emerald-900/60">No purchases</p> : <div className="max-h-[34rem] overflow-auto" role="region" aria-label={`${title} table`} tabIndex={0}>
      <table className="w-full border-collapse text-sm"><thead className="sticky top-0 z-20"><tr className="bg-[#0f3146] text-white">{headings.map((heading, index) => <th key={heading} scope="col" className={`border-r border-emerald-400/20 bg-[#0f3146] px-3 py-3 whitespace-nowrap ${index === 0 ? "sticky left-0 z-30 text-left" : "text-right"}`}>{heading}</th>)}</tr></thead><tbody>{children}</tbody></table>
    </div>}
  </section>;
}
