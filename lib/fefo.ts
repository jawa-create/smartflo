import type { Prisma } from "@prisma/client";
import { startOfDay } from "./dates";

export class StockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StockError";
  }
}

export async function allocateFefo(
  tx: Prisma.TransactionClient,
  productId: string,
  qtyNeeded: number,
) {
  if (qtyNeeded <= 0) throw new StockError("Quantity must be more than 0");

  const today = startOfDay();
  const batches = await tx.batch.findMany({
    where: {
      productId,
      qtyOnHand: { gt: 0 },
      expiryDate: { gte: today },
    },
    orderBy: [{ expiryDate: "asc" }, { receivedAt: "asc" }],
  });

  const available = batches.reduce((s, b) => s + b.qtyOnHand, 0);
  if (available + 0.0001 < qtyNeeded) {
    const product = await tx.product.findUnique({ where: { id: productId } });
    throw new StockError(
      `Not enough stock for ${product?.name ?? "item"} (need ${qtyNeeded}, have ${available})`,
    );
  }

  let left = qtyNeeded;
  const allocations: { batchId: string; qty: number; unitCost: number; expiryDate: Date }[] = [];

  for (const batch of batches) {
    if (left <= 0) break;
    const take = Math.min(batch.qtyOnHand, left);
    const updated = await tx.batch.updateMany({
      where: { id: batch.id, qtyOnHand: { gte: take } },
      data: { qtyOnHand: { decrement: take } },
    });
    if (updated.count !== 1) {
      throw new StockError("Stock changed on another device. Please try again.");
    }
    allocations.push({
      batchId: batch.id,
      qty: take,
      unitCost: batch.unitCost,
      expiryDate: batch.expiryDate,
    });
    left -= take;
  }

  if (left > 0.0001) {
    throw new StockError("Stock changed on another device. Please try again.");
  }

  return allocations;
}

export function nearestExpiryWarning(
  expiry: Date,
  warningDays: number,
) {
  const days = Math.round((startOfDay(expiry).getTime() - startOfDay().getTime()) / 86400000);
  if (days < 0) return { level: "expired" as const, days };
  if (days <= warningDays) return { level: "soon" as const, days };
  return { level: "ok" as const, days };
}
