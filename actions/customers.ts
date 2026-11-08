"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { recalcCustomerBalance } from "@/lib/balance";
import { canonicalizeCity } from "@/lib/pakistan-cities";
import {
  resolveNewUntilOnSave,
  type CustomerLifecycle,
} from "@/lib/customers";

function parseSegment(raw: FormDataEntryValue | null | undefined): CustomerLifecycle {
  return String(raw ?? "old") === "new" ? "new" : "old";
}

export async function saveCustomer(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const phoneField = formData.get("phone");
  const phone = phoneField === null ? undefined : String(phoneField).trim();
  const address = canonicalizeCity(String(formData.get("address") ?? ""));
  const openingBalance = Number(formData.get("openingBalance") ?? 0);
  const segment = parseSegment(formData.get("segment"));
  if (!name) return { error: "Name is required" };

  if (id) {
    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) return { error: "Customer not found" };
    const newUntil = resolveNewUntilOnSave({
      segment,
      previousNewUntil: existing.newUntil,
    });
    await prisma.customer.update({
      where: { id },
      data: { name, ...(phone !== undefined ? { phone } : {}), address, openingBalance, newUntil },
    });
    await recalcCustomerBalance(prisma, id);
  } else {
    const newUntil = resolveNewUntilOnSave({ segment });
    const c = await prisma.customer.create({
      data: {
        name,
        phone: phone ?? "",
        address,
        openingBalance,
        balance: openingBalance,
        newUntil,
      },
    });
    await recalcCustomerBalance(prisma, c.id);
    revalidatePath("/customers");
    return {
      ok: true,
      customer: {
        id: c.id,
        name: c.name,
        phone: c.phone,
        balance: c.balance,
        walkIn: c.walkIn,
      },
    };
  }
  revalidatePath("/customers");
  return { ok: true };
}

export async function createCustomerQuick(input: {
  name: string;
  phone?: string;
  address?: string;
  segment?: CustomerLifecycle;
}) {
  await requireUser();
  const name = input.name.trim();
  const phone = (input.phone ?? "").trim();
  const address = canonicalizeCity(input.address ?? "");
  const segment: CustomerLifecycle = input.segment === "new" ? "new" : "old";
  if (!name) return { error: "Name is required" };
  const newUntil = resolveNewUntilOnSave({ segment });
  const c = await prisma.customer.create({
    data: { name, phone, address, balance: 0, newUntil },
  });
  revalidatePath("/customers");
  return {
    ok: true as const,
    customer: {
      id: c.id,
      name: c.name,
      phone: c.phone,
      address: c.address,
      balance: c.balance,
      walkIn: c.walkIn,
    },
  };
}
