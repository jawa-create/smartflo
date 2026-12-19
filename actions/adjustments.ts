"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireOwner } from "@/lib/session";
import { parseInputDate } from "@/lib/dates";

export async function adjustStock(formData: FormData) {
  const user = await requireOwner();
  const batchId = String(formData.get("batchId") ?? "");
  const qtyRaw = String(formData.get("qtyDelta") ?? "").trim();
  const qtyDelta = qtyRaw === "" ? 0 : Number(qtyRaw);
  const reason = String(formData.get("reason") ?? "").trim();
  const expiryRaw = String(formData.get("expiryDate") ?? "").trim();
  const expiry = expiryRaw ? parseInputDate(expiryRaw) : null;

  if (!batchId) return { error: "Batch is required" };
  if (!Number.isFinite(qtyDelta)) return { error: "Quantity change is invalid" };
  if (!reason) return { error: "Write a reason (damage, count, expiry, etc.)" };

  const batch = await prisma.batch.findUnique({ where: { id: batchId } });
  if (!batch) return { error: "Batch not found" };

  const expiryChanged = expiry && expiry.getTime() !== batch.expiryDate.getTime();
  if (!qtyDelta && !expiryChanged) {
    return { error: "Change quantity or expiry, then save" };
  }
  if (expiryRaw && !expiry) return { error: "Expiry date is invalid" };
  if (batch.qtyOnHand + qtyDelta < -0.0001) {
    return { error: "Would make stock negative" };
  }

  const note = expiryChanged ? `${reason} · expiry → ${expiryRaw}` : reason;

  await prisma.$transaction([
    prisma.batch.update({
      where: { id: batchId },
      data: {
        ...(qtyDelta ? { qtyOnHand: { increment: qtyDelta } } : {}),
        ...(expiryChanged && expiry ? { expiryDate: expiry } : {}),
      },
    }),
    prisma.stockAdjustment.create({
      data: {
        batchId,
        qtyDelta,
        reason: note,
        createdById: user.sub,
      },
    }),
  ]);

  revalidatePath("/stock");
  revalidatePath(`/stock/${batch.productId}`);
  revalidatePath("/");
  return { ok: true };
}
