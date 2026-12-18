"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { roundMoney } from "@/lib/money";
import { nextNumber } from "@/lib/numbers";
import { STOCK_IN_SUPPLIER } from "@/lib/purchases";

export type PurchaseLineInput = {
  productId: string;
  qty: number;
  unitCost: number;
  salePrice?: number;
  expiryDate: string;
  batchNo?: string;
};

async function ensureStockInSupplierId() {
  const existing = await prisma.supplier.findFirst({
    where: { name: STOCK_IN_SUPPLIER },
    select: { id: true },
  });
  if (existing) return existing.id;
  const created = await prisma.supplier.create({
    data: {
      name: STOCK_IN_SUPPLIER,
      notes: "Auto for receive stock (no supplier selected)",
      active: false,
    },
    select: { id: true },
  });
  return created.id;
}

export async function createPurchase(input: {
  date?: string;
  notes?: string;
  lines: PurchaseLineInput[];
}) {
  const user = await requireUser();
  if (!input.lines.length) return { error: "Add at least one product" };

  for (const line of input.lines) {
    if (!line.productId || line.qty <= 0 || !line.expiryDate) {
      return { error: "Each line needs product, qty, and expiry" };
    }
  }

  const supplierId = await ensureStockInSupplierId();

  const purchase = await prisma.$transaction(async (tx) => {
    const p = await tx.purchase.create({
      data: {
        number: await nextNumber(tx, "purchase"),
        supplierId,
        date: input.date ? new Date(input.date) : new Date(),
        notes: input.notes ?? "",
        createdById: user.sub,
      },
    });
    for (const line of input.lines) {
      const pl = await tx.purchaseLine.create({
        data: {
          purchaseId: p.id,
          productId: line.productId,
          qty: line.qty,
          unitCost: line.unitCost,
          expiryDate: new Date(line.expiryDate),
          batchNo: line.batchNo ?? "",
        },
      });
      await tx.batch.create({
        data: {
          productId: line.productId,
          supplierId,
          purchaseLineId: pl.id,
          batchNo: line.batchNo ?? "",
          expiryDate: new Date(line.expiryDate),
          qtyOnHand: line.qty,
          unitCost: roundMoney(line.unitCost),
        },
      });
      await tx.product.update({
        where: { id: line.productId },
        data: {
          defaultCost: roundMoney(line.unitCost),
          ...(line.salePrice !== undefined && line.salePrice >= 0
            ? { salePrice: roundMoney(line.salePrice) }
            : {}),
        },
      });
    }
    return p;
  });

  revalidatePath("/purchases");
  revalidatePath("/stock");
  revalidatePath("/");
  return { ok: true, id: purchase.id };
}
