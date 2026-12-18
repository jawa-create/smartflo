"use server";

import { randomBytes } from "node:crypto";
import type { User } from "@prisma/client";
import { canLinkGoogle, verifyGoogleIdentity } from "@/lib/google-identity";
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

  return startSession(user, next);
}

const challengeCookie = process.env.NODE_ENV === "production" ? "__Host-sf_google" : "sf_google";

export async function beginGoogleLogin() {
  if (!process.env.GOOGLE_CLIENT_ID) throw new Error("Google sign-in is disabled");
  const nonce = randomBytes(32).toString("hex");
  const jar = await cookies();
  jar.set(challengeCookie, nonce, {
    httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: 300,
  });
  return nonce;
}

export async function googleLogin(credential: string, next: string) {
  const jar = await cookies();
  const nonce = jar.get(challengeCookie)?.value;
  jar.delete(challengeCookie);
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const denied = { error: "Use the Google account registered with your workspace or sign in with your password." };
  if (!nonce || !clientId) return denied;

  const identity = await verifyGoogleIdentity(credential, clientId, nonce).catch(() => null);
  if (!identity) return denied;

  const { email, subject } = identity;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !canLinkGoogle(user, subject)) return denied;

  if (!user.googleSubject) {
    // A concurrent request must never overwrite a different linked identity.
    const linked = await prisma.user.updateMany({
      where: { id: user.id, active: true, email, googleSubject: null },
      data: { googleSubject: subject },
    });
    if (!linked.count) return denied;
  }
  return startSession(user, next);
}

async function startSession(user: User, next: string): Promise<never> {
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
  const destination = typeof next === "string" ? next.trim().replace(/[\t\n\r]/g, "") : "/";
  redirect(/^\/(?![\\/])/.test(destination) ? destination : "/");
}

export async function logoutAction() {
  const jar = await cookies();
  jar.delete(COOKIE);
  jar.delete(challengeCookie);
  redirect("/login");
}
