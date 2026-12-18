"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export async function saveSupplier(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  if (!name) return { error: "Name is required" };
  if (id) {
    await prisma.supplier.update({ where: { id }, data: { name, phone, notes } });
  } else {
    await prisma.supplier.create({ data: { name, phone, notes } });
  }
  revalidatePath("/suppliers");
  revalidatePath("/purchases");
  return { ok: true };
}
