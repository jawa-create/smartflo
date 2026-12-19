import { SignJWT, jwtVerify } from "jose";

export const COOKIE = "smartflo_session";

export type SessionPayload = {
  sub: string;
  email: string;
  name: string;
  role: "owner" | "staff";
};

function secret() {
  const s = process.env.SMARTFLO_AUTH_SECRET;
  if (!s || s.trim().length < 32 || s.startsWith("replace-with-")) {
    throw new Error("Set SMARTFLO_AUTH_SECRET to a unique random value of at least 32 characters.");
  }
  return new TextEncoder().encode(s);
}

export async function signSession(payload: SessionPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
}

export async function readSessionToken(token: string | undefined) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}
