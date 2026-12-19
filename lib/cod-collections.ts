import type { Prisma } from "@prisma/client";
import { roundMoney, safeAmount } from "./money";

export type CollectionView = "pending" | "paid" | "all";
export const COD_GOVERNMENT_CUT_RATE = 0.04;

// Estimate the payout without changing the amount the customer paid.
export function afterCodGovernmentCut(amount: number) {
  return roundMoney(safeAmount(amount) * (1 - COD_GOVERNMENT_CUT_RATE));
}

export function collectionView(value?: string): CollectionView {
  if (value === "paid" || value === "received") return "paid";
  return value === "all" ? "all" : "pending";
}

export function collectionWhere(view: CollectionView): Prisma.ShipmentLogWhereInput {
  const parcels = { deletedAt: null, type: "cod" };
  if (view === "all") return parcels;
  if (view === "paid") return { ...parcels, paymentStatus: "received" };
  return {
    ...parcels,
    paymentStatus: "pending",
    deliveryStatus: { not: "return_to_origin" },
  };
}

export function parcelLabel(number: number | null) {
  return number === null ? "September carryover" : `#${number}`;
}

export function collectionLabel(parcel: { paymentStatus: string; deliveryStatus: string }) {
  if (parcel.paymentStatus === "received") return "Paid";
  return parcel.deliveryStatus === "return_to_origin" ? "Returned — no collection due" : "Pending";
}

export async function setParcelCollection(
  tx: Prisma.TransactionClient,
  id: string,
  next: "pending" | "received",
  userId: string,
) {
  // Use the same lock as parcel edits and deletions before reading the balance.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`parcel:${id}`}))`;
  const parcel = await tx.shipmentLog.findUniqueOrThrow({ where: { id } });
  if (parcel.deletedAt) throw new Error("This parcel has been deleted");
  if (parcel.type !== "cod") throw new Error("Only COD parcels have collections");
  if (parcel.paymentStatus === next) return;
  if (next === "received" && parcel.deliveryStatus === "return_to_origin") {
    throw new Error("An unpaid returned parcel has no collection due");
  }

  await tx.shipmentLog.update({
    where: { id },
    data: { paymentStatus: next, receivedAt: next === "received" ? new Date() : null },
  });
  await tx.shipmentCollectionEvent.create({
    data: { shipmentLogId: id, fromStatus: parcel.paymentStatus, toStatus: next, userId },
  });
}
