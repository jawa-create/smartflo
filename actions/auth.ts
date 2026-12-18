"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { COOKIE, signSession } from "@/lib/session";

export async function loginAction(_state: { error?: string } | null, formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/") || "/";

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active) {
    return { error: "Wrong email or password" };
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return { error: "Wrong email or password" };

  const token = await signSession({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role === "owner" ? "owner" : "staff",
  });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(/^\/(?![\\/])/.test(next) ? next : "/");
}

export async function logoutAction() {
  const jar = await cookies();
  jar.delete(COOKIE);
  redirect("/login");
}
