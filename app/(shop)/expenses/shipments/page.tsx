import { parcelLabel } from "@/lib/cod-collections";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { monthBounds, isShipmentCategory, isAutoShipmentExpense, monthKey } from "@/lib/report-periods";
import { sumAmounts, money } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { DeleteExpenseButton } from "@/components/delete-expense-button";
export const dynamic="force-dynamic";
export default async function ShipmentExpenses({searchParams}:{searchParams:Promise<{month?:string}>}) {
  const key=(await searchParams).month??monthKey(new Date());
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) notFound();
  const range=monthBounds(key);
  const [logs,expenses]=await Promise.all([
    prisma.shipmentLog.findMany({where:{date:range,deletedAt:null},orderBy:{date:"asc"}}),
    prisma.expense.findMany({where:{type:"office",date:range}}),
  ]);
  const manual=expenses.filter(e=>isShipmentCategory(e.category)&&!isAutoShipmentExpense(e.sourceKey));
  const total=sumAmounts([...logs.map(l=>l.shippingCost),...manual.map(e=>e.amount)]);
  return <div className="space-y-4">
    <PageHeader title={`Shipments · ${key}`} />
    <div className="rounded-2xl bg-teal-800 p-4 text-white"><p>Monthly total</p><p className="text-3xl font-bold">{money(total)}</p><p className="mt-2 text-sm">Parcel charges {money(sumAmounts(logs.map(l=>l.shippingCost)))} · Manual entries {money(sumAmounts(manual.map(e=>e.amount)))}</p></div>
    <h2 className="font-semibold">Shipment Log charges</h2>
    {logs.length?logs.map(l=><Link key={l.id} href={`/shipment-log/${l.id}`} className="flex justify-between gap-3 rounded-xl bg-white p-3"><span>{parcelLabel(l.number)} · {l.recipientName}<span className="block text-xs text-emerald-900/60">{l.courier} · {fmtDate(l.date)}</span></span><strong>{money(l.shippingCost)}</strong></Link>):<p className="text-sm">No parcels recorded for this month.</p>}
    <h2 className="font-semibold">Manual shipment expenses</h2>
    {manual.map(e=><div key={e.id} className="flex justify-between rounded-xl bg-white p-3"><Link href={`/expenses/new?id=${e.id}`}><p>{fmtDate(e.date)} · {money(e.amount)}</p><p className="text-xs">{e.notes||"Manual expense"}</p></Link><DeleteExpenseButton id={e.id}/></div>)}
    <Link href="/expenses/new" className="block rounded-xl bg-white p-3 text-center font-semibold text-teal-800">Add manual expense</Link>
    <Link href="/expenses" className="block text-center text-sm text-teal-800">Back to expenses</Link>
  </div>;
}
