import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { money } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { Badge, Card } from "@/components/ui";
import {
  labelPaymentStatus,
  labelShipmentType,
} from "@/lib/shipments";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";

export const dynamic = "force-dynamic";

export default async function ShipmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ship = await prisma.shipment.findUnique({
    where: { id },
    include: { invoice: { include: { customer: true } } },
  });
  if (!ship) notFound();
  const digits = await getInvoiceNumberDigits();
  const invLabel = formatInvoiceNumber(ship.invoice.number, digits);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Previous COD record"
        subtitle={`${ship.courier} · Invoice ${invLabel} · ${fmtDate(ship.date)}`}
      />
      <Card>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-emerald-900/60">Customer</p>
            <p className="text-lg font-semibold">{ship.recipientName}</p>
            <Link href={`/invoices/${ship.invoiceId}`} className="text-sm font-medium text-teal-800">
              Invoice {invLabel}
            </Link>
          </div>
          <Badge tone={ship.deliveryStatus === "return_to_origin" || ship.invoice.status === "returned" ? "neutral" : ship.paymentStatus === "received" ? "good" : "warn"}>
            {ship.deliveryStatus === "return_to_origin" || ship.invoice.status === "returned" ? "Returned" : labelPaymentStatus(ship.paymentStatus, ship.type)}
          </Badge>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-emerald-900/60">Type</p>
            <p className="font-semibold">{labelShipmentType(ship.type)}</p>
          </div>
          <div>
            <p className="text-emerald-900/60">Courier</p>
            <p className="font-semibold">{ship.courier}</p>
          </div>
          {ship.type === "cod" ? (
            <>
              <div>
                <p className="text-emerald-900/60">COD amount</p>
                <p className="font-semibold">{money(ship.codAmount)}</p>
              </div>
              <div>
                <p className="text-emerald-900/60">COD payment</p>
                <p className="font-semibold">{labelPaymentStatus(ship.paymentStatus, ship.type)}</p>
              </div>
            </>
          ) : null}
        </div>
      </Card>

      <p className="rounded-xl bg-emerald-50 p-3 text-sm">Historical invoice-linked record · read-only. Current COD collections are managed from tracked parcels.</p>
      <Link href="/shipments/history" className="block py-3 font-semibold text-teal-800">Back to previous COD history</Link>
    </div>
  );
}
