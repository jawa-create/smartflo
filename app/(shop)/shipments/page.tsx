import { prisma } from "@/lib/prisma";
import { collectionView, collectionWhere } from "@/lib/cod-collections";
import { reportDate } from "@/lib/report-values";
import { CodPaymentsScreen } from "@/components/cod-payments-screen";

export const dynamic = "force-dynamic";

export default async function ShipmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const status = collectionView((await searchParams).status);
  const parcels = await prisma.shipmentLog.findMany({
    where: collectionWhere("all"),
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    select: {
      id: true, number: true, recipientName: true, destination: true,
      courier: true, trackingNumber: true, codAmount: true,
      deliveryStatus: true, paymentStatus: true, date: true, receivedAt: true,
    },
  });
  return <CodPaymentsScreen initialView={status} parcels={parcels.map(parcel => ({
    ...parcel, date: reportDate(parcel.date), receivedAt: parcel.receivedAt?.toISOString() ?? null,
  }))} />;
}
