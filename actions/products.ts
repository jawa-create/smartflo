"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { parseInputDate } from "@/lib/dates";
import { roundMoney } from "@/lib/money";
import { normalizeOwnerSource } from "@/lib/product-sources";

type Tx = Prisma.TransactionClient;

/** Keep batch + sold-line costs in sync with the product owner cost. */
async function syncProductUnitCost(tx: Tx, productId: string, unitCost: number) {
  const cost = roundMoney(Math.max(0, unitCost));
  await tx.batch.updateMany({
    where: { productId },
    data: { unitCost: cost },
  });
  const lines = await tx.invoiceLine.findMany({
    where: { productId },
    select: { id: true },
  });
  if (lines.length) {
    await tx.invoiceLineBatch.updateMany({
      where: { invoiceLineId: { in: lines.map((l) => l.id) } },
      data: { unitCost: cost },
    });
  }
}

export async function saveProduct(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const unit = String(formData.get("unit") ?? "pcs").trim() || "pcs";
  const salePrice = Number(formData.get("salePrice") ?? 0);
  const defaultCost = Number(formData.get("defaultCost") ?? 0);
  const minStock = Number(formData.get("minStock") ?? 0);
  const ownerSource = normalizeOwnerSource(String(formData.get("ownerSource") ?? "Company"));
  if (!name) return { error: "Name is required" };
  if (salePrice < 0) return { error: "Sale price is invalid" };
  if (!Number.isFinite(defaultCost) || defaultCost < 0) {
    return { error: "Owner cost is invalid" };
  }

  const data = {
    name,
    unit,
    salePrice: roundMoney(salePrice),
    defaultCost: roundMoney(defaultCost),
    minStock,
    ownerSource,
  };
  if (id) {
    await prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data });
      // Always sync — fixes earlier edits that only changed product.defaultCost.
      await syncProductUnitCost(tx, id, data.defaultCost);
    });
  } else {
    const openingQty = Number(formData.get("openingQty") ?? 0);
    if (!Number.isFinite(openingQty) || openingQty < 0) {
      return { error: "Opening qty is invalid" };
    }
    const expiry = parseInputDate(String(formData.get("expiryDate") ?? ""));
    if (openingQty > 0 && !expiry) {
      return { error: "Expiry date is required for opening stock" };
    }

    await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({ data });
      if (openingQty > 0 && expiry) {
        await tx.batch.create({
          data: {
            productId: product.id,
            expiryDate: expiry,
            qtyOnHand: openingQty,
            unitCost: data.defaultCost,
          },
        });
      }
    });
  }
  revalidatePath("/stock");
  if (id) revalidatePath(`/stock/${id}`);
  revalidatePath("/");
  revalidatePath("/reports");
  revalidatePath("/invoices");
  return { ok: true };
}

export async function setProductActive(id: string, active: boolean) {
  await requireUser();
  await prisma.product.update({ where: { id }, data: { active } });
  revalidatePath("/stock");
}

/** Hard-delete only if the product was never sold, purchased, or returned. */
export async function deleteProduct(id: string) {
  await requireUser();
  if (!id) return { error: "Product missing" };

  const product = await prisma.product.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          invoiceLines: true,
          purchaseLines: true,
          salesReturnLines: true,
          purchaseReturnLines: true,
        },
      },
      batches: { select: { id: true } },
    },
  });
  if (!product) return { error: "Product not found" };

  const used =
    product._count.invoiceLines +
    product._count.purchaseLines +
    product._count.salesReturnLines +
    product._count.purchaseReturnLines;
  if (used > 0) {
    return {
      error:
        "Cannot delete — this product is on invoices or stock receives. Adjust qty instead, or keep it.",
    };
  }

  const batchIds = product.batches.map((b) => b.id);
  await prisma.$transaction(async (tx) => {
    if (batchIds.length) {
      await tx.stockAdjustment.deleteMany({ where: { batchId: { in: batchIds } } });
      await tx.batch.deleteMany({ where: { productId: id } });
    }
    await tx.product.delete({ where: { id } });
  });

  revalidatePath("/stock");
  revalidatePath("/");
  revalidatePath("/reports");
  revalidatePath("/invoices");
  return { ok: true as const };
}
