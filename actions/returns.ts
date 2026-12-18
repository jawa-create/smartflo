"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { StockError } from "@/lib/fefo";
import { nextNumber } from "@/lib/numbers";
import { processSalesReturn } from "@/lib/process-sales-return";

export async function createSalesReturn(input: {
  invoiceId: string;
  lines: { invoiceLineId: string; qty: number }[];
  restock?: boolean;
  reason?: string;
}) {
  const user = await requireUser();
  if (input.lines.some(l => !Number.isFinite(l.qty) || l.qty < 0)) return { error: "Enter valid return quantities" };
  const wanted = input.lines.filter(l => l.qty > 0);
  if (!wanted.length) return { error: "Pick qty to return" };
  if (new Set(wanted.map(l => l.invoiceLineId)).size !== wanted.length) return { error: "Each product can appear only once" };
  try {
    const ret = await prisma.$transaction(async tx => {
      return processSalesReturn(tx, input, user.sub);
    }, { maxWait: 10000, timeout: 20000 });
    for (const path of ["/", "/invoices", `/invoices/${input.invoiceId}`, "/stock", "/reports", "/returns", "/customers", "/shipments", "/expenses"]) revalidatePath(path);
    return { ok: true, id: ret.id };
  } catch (e) {
    if (e instanceof StockError || e instanceof Error && e.message.includes("allocations")) return { error: e.message };
    console.error(e); return { error: "Could not save return" };
  }
}

export async function createPurchaseReturn(input: {
  purchaseId: string;
  lines: { batchId: string; qty: number }[];
}) {
  await requireUser();
  const wanted = input.lines.filter((l) => l.qty > 0);
  if (!wanted.length) return { error: "Pick qty to return" };

  try {
    const ret = await prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUniqueOrThrow({
        where: { id: input.purchaseId },
      });
      const created = await tx.purchaseReturn.create({
        data: {
          number: await nextNumber(tx, "purchaseReturn"),
          purchaseId: input.purchaseId,
          date: purchase.date,
          reason: "",
        },
      });
      for (const w of wanted) {
        const batch = await tx.batch.findUniqueOrThrow({ where: { id: w.batchId } });
        if (w.qty > batch.qtyOnHand + 0.0001) {
          throw new StockError("Not enough qty left in that batch");
        }
        await tx.batch.update({
          where: { id: batch.id },
          data: { qtyOnHand: { decrement: w.qty } },
        });
        await tx.purchaseReturnLine.create({
          data: {
            purchaseReturnId: created.id,
            productId: batch.productId,
            batchId: batch.id,
            qty: w.qty,
          },
        });
      }
      return created;
    });
    revalidatePath("/purchases");
    revalidatePath("/stock");
    revalidatePath("/returns");
    return { ok: true, id: ret.id };
  } catch (e) {
    if (e instanceof StockError) return { error: e.message };
    console.error(e);
    return { error: "Could not save purchase return" };
  }
}
