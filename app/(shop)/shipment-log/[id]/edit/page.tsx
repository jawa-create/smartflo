import { parcelLabel } from "@/lib/cod-collections";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { ShipmentLogForm } from "@/components/shipment-log-form";
import { toInputDate } from "@/lib/dates";
import { normalizeLogStatus } from "@/lib/courier-track";

export default async function EditShipmentLogPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const log = await prisma.shipmentLog.findUnique({ where: { id } });
  if (!log || log.deletedAt) notFound();

  return (
    <div>
      <PageHeader title={`Edit ${parcelLabel(log.number)}`} subtitle={log.recipientName} />
      <ShipmentLogForm
        mode="edit"
        logId={log.id}
        carryover={!!log.migrationKey}
        initial={{
          date: toInputDate(log.date),
          recipientName: log.recipientName,
          destination: log.destination,
          courier: log.courier,
          trackingNumber: log.trackingNumber,
          webtrackCode: log.webtrackCode,
          type: log.type as "cod" | "non_cod",
          codAmount: log.codAmount,
          shippingCost: log.shippingCost,
          deliveryStatus: normalizeLogStatus(log.deliveryStatus),
        }}
      />
    </div>
  );
}
