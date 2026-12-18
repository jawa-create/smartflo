"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireOwner } from "@/lib/session";

export async function saveShopSettings(formData: FormData) {
  await requireOwner();
  await prisma.shopSettings.upsert({
    where: { id: "default" },
    update: {
      name: String(formData.get("name") ?? "").trim() || "Smartflo",
      phone: String(formData.get("phone") ?? "").trim(),
      address: String(formData.get("address") ?? "").trim(),
      expiryWarningDays: Number(formData.get("expiryWarningDays") ?? 180) || 180,
    },
    create: {
      id: "default",
      name: String(formData.get("name") ?? "").trim() || "Smartflo",
      phone: String(formData.get("phone") ?? "").trim(),
      address: String(formData.get("address") ?? "").trim(),
      expiryWarningDays: Number(formData.get("expiryWarningDays") ?? 180) || 180,
    },
  });
  revalidatePath("/");
  revalidatePath("/settings");
  return { ok: true };
}

export async function createUser(formData: FormData) {
  await requireOwner();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "staff") === "owner" ? "owner" : "staff";
  if (!name || !email || password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    return { error: "Enter a name, email and password of at least 12 characters (up to 72 bytes)." };
  }
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return { error: "That email is already used" };
  await prisma.user.create({
    data: {
      name,
      email,
      role,
      passwordHash: await bcrypt.hash(password, 10),
    },
  });
  revalidatePath("/settings");
  return { ok: true };
}

export async function setUserActive(id: string, active: boolean) {
  await requireOwner();
  await prisma.user.update({ where: { id }, data: { active } });
  revalidatePath("/settings");
}
