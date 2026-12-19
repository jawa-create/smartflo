import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtDate } from "@/lib/dates";
import { money } from "@/lib/money";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
export const dynamic = "force-dynamic";
export default async function CodHistoryPage() {
  const records = await prisma.shipment.findMany({ where: { type: "cod" }, orderBy: { date: "desc" }, include: { invoice: true } });
  return <div className="space-y-3"><PageHeader title="Previous COD history" subtitle="Read-only invoice-linked records. These are separate from current parcel collections." />
    <Link href="/shipments" className="block py-3 font-semibold text-teal-800">Current COD payments</Link>
    {records.map(record => <Link key={record.id} href={`/shipments/${record.id}`} className="block"><Card><p className="font-semibold">{record.recipientName} · {money(record.codAmount)}</p><p className="text-sm">{fmtDate(record.date)} · Invoice {record.invoice.number} · {record.paymentStatus}</p></Card></Link>)}
  </div>;
}
