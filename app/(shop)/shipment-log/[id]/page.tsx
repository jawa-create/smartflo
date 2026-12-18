import { ParcelCollectionButton } from "@/components/parcel-collection-button";
import { parcelLabel, collectionLabel } from "@/lib/cod-collections";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { money } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, PrimaryLink } from "@/components/ui";
import { TrackShipmentButton } from "@/components/track-shipment-button";
import { ShipmentLogDeleteButton } from "@/components/shipment-log-delete-button";
import { labelShipmentType } from "@/lib/shipments";
import { labelLogDeliveryStatus, statusTone } from "@/lib/courier-track";

export const dynamic = "force-dynamic";

export default async function ShipmentLogDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const log = await prisma.shipmentLog.findUnique({ where: { id } });
  if (!log || log.deletedAt) notFound();

  return (
    <div className="space-y-4">
      <PageHeader
        title={` ${parcelLabel(log.number)} · ${log.recipientName}`}
        subtitle={`${log.courier} · ${fmtDate(log.date)}`}
      />
      <Card
        className={
          log.deliveryStatus === "delivered"
            ? "border border-emerald-500/40 bg-emerald-50/70"
            : ""
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm text-emerald-900/60">Tracking / CN</p>
            <p className="break-all font-mono text-lg font-semibold text-teal-950">
              {log.trackingNumber || "—"}
            </p>
            {log.courier === "Daewoo" ? (
              <p className="mt-1 text-sm text-emerald-900/70">
                Webtrack: <span className="font-semibold">{log.webtrackCode || "—"}</span>
              </p>
            ) : null}
            <p className="mt-1 text-sm text-emerald-900/70">
              Destination: <span className="font-semibold">{log.destination || "—"}</span>
            </p>
          </div>
          <Badge tone={statusTone(log.deliveryStatus)}>
            {labelLogDeliveryStatus(log.deliveryStatus)}
          </Badge>
        </div>
        {log.trackingNumber ? (
          <div className="mt-3">
            <TrackShipmentButton
              courier={log.courier}
              trackingNumber={log.trackingNumber}
              className="w-full py-3"
            />
          </div>
        ) : null}
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-emerald-900/60">Type</p>
            <p className="font-semibold">{labelShipmentType(log.type)}</p>
          </div>
          <div>
            <p className="text-emerald-900/60">Courier</p>
            <p className="font-semibold">{log.courier}</p>
          </div>
          {log.type === "cod" ? (
            <div>
              <p className="text-emerald-900/60">COD amount</p>
              <p className="font-semibold">{money(log.codAmount)}</p>
            </div>
          ) : null}
          <div>
            <p className="text-emerald-900/60">Shipment charges</p>
            <p className="font-semibold">{log.migrationKey && log.shippingCost === 0 ? "Unavailable" : money(log.shippingCost)}</p>
          </div>
        </div>
      </Card>

      {log.type === "cod" ? <Card><p className="font-semibold">COD · {collectionLabel(log)}</p>{log.receivedAt ? <p className="text-sm">Received {fmtDate(log.receivedAt)}</p> : null}{log.deliveryStatus === "return_to_origin" && log.paymentStatus === "received" ? <p className="text-amber-800">Received collection on returned parcel — review needed.</p> : null}<ParcelCollectionButton id={log.id} paymentStatus={log.paymentStatus} returned={log.deliveryStatus === "return_to_origin"} /></Card> : null}
      <PrimaryLink href={`/shipment-log/${log.id}/edit`}>Edit details</PrimaryLink>
      <Link href="/shipment-log" className="block text-center text-sm font-medium text-teal-800">
        Back to log
      </Link>

      <ShipmentLogDeleteButton logId={log.id} />
    </div>
  );
}
