import { prisma } from "@/lib/prisma";
import { ShipmentLogScreen } from "@/components/shipment-log-screen";
import { startOfDay, endOfDay, toInputDate, parseInputDate } from "@/lib/dates";
import { normalizeLogStatus } from "@/lib/courier-track";
import { COURIERS } from "@/lib/shipments";

export const dynamic = "force-dynamic";

export default async function ShipmentLogPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string; to?: string; status?: string; kind?: string;
    courier?: string; q?: string; sort?: string;
  }>;
}) {
  const sp = await searchParams;
  const statuses = ["open", "all", "in_transit", "out_for_delivery", "delivered", "return_to_origin"];
  const status = sp.status && statuses.includes(sp.status) ? sp.status : "open";
  const kind = sp.kind === "cod" || sp.kind === "non_cod" ? sp.kind : "";
  const courier = COURIERS.find((c) => c === sp.courier) ?? "";
  const sort = sp.sort === "newest" || sp.sort === "cod" ? sp.sort : "oldest";
  const q = (sp.q ?? "").trim();
  // Keep the same date window when switching tabs. Either date can be used alone.
  let fromParsed = parseInputDate(sp.from ?? "");
  let toParsed = parseInputDate(sp.to ?? "");
  if (fromParsed && toParsed && fromParsed > toParsed) {
    [fromParsed, toParsed] = [toParsed, fromParsed];
  }
  const from = fromParsed ? toInputDate(fromParsed) : "";
  const to = toParsed ? toInputDate(toParsed) : "";

  const logs = await prisma.shipmentLog.findMany({
    where: { deletedAt: null, ...(fromParsed || toParsed
        ? {
          date: {
            ...(fromParsed ? { gte: startOfDay(fromParsed) } : {}),
            ...(toParsed ? { lte: endOfDay(toParsed) } : {}),
          }
        }
        : {}) },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      number: true,
      paymentStatus: true,
      date: true,
      recipientName: true,
      destination: true,
      courier: true,
      trackingNumber: true,
      webtrackCode: true,
      type: true,
      codAmount: true,
      deliveryStatus: true,
    },
  });

  const parcels = logs.map((l) => ({
    id: l.id,
    number: l.number,
    paymentStatus: l.paymentStatus,
    date: toInputDate(l.date),
    recipientName: l.recipientName,
    destination: l.destination,
    courier: l.courier,
    trackingNumber: l.trackingNumber,
    webtrackCode: l.webtrackCode,
    type: l.type,
    codAmount: l.codAmount,
    deliveryStatus: normalizeLogStatus(l.deliveryStatus),
  }));

  return (
    <ShipmentLogScreen
      key={[from, to, status, kind, courier, sort, q].join(":")}
      parcels={parcels} from={from} to={to} status={status} kind={kind}
      courier={courier} initialQuery={q} initialSort={sort}
    />
  );
}
