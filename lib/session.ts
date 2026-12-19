import { cookies } from "next/headers";
import { COOKIE, readSessionToken, type SessionPayload } from "./token";

export type { SessionPayload };
export { COOKIE, readSessionToken, signSession } from "./token";

export async function getSession() {
  const jar = await cookies();
  return readSessionToken(jar.get(COOKIE)?.value);
}

export async function requireUser() {
  const s = await getSession();
  if (!s) throw new Error("Not signed in");
  return s;
}

export async function requireOwner() {
  const s = await requireUser();
  if (s.role !== "owner") throw new Error("Owner only");
  return s;
}
