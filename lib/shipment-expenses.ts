import type { Prisma } from "@prisma/client";
import { monthBounds, REPORT_START } from "./report-periods";
import { sumAmounts } from "./money";

/** Caller holds a transaction. Lock each month before changing parcels to serialize totals. */
export async function lockShipmentMonths(tx: Prisma.TransactionClient, keys: string[]) {
  for (const key of [...new Set(keys)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`shipment-log:${key}`}))`;
  }
}
export async function syncShipmentMonth(tx: Prisma.TransactionClient, key: string, userId: string) {
  const range = monthBounds(key);
  if (range.gte < REPORT_START) return;
  const parcels = await tx.shipmentLog.findMany({ where: { date: range, deletedAt: null }, select: { shippingCost: true } });
  const amount = sumAmounts(parcels.map(p => p.shippingCost));
  const sourceKey = `shipment-log:${key}`;
  const existing = await tx.expense.findUnique({ where: { sourceKey } });
  if ((!parcels.length || amount === 0) && !existing) return;
  await tx.expense.upsert({ where: { sourceKey }, create: {
    sourceKey, type: "office", category: "Shipments", amount, date: range.gte,
    notes: `Shipment Log charges for ${key}`, createdById: userId,
  }, update: { amount, notes: `Shipment Log charges for ${key}` } });
}
