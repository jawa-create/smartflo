import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export async function verifyGoogleIdentity(
  credential: string,
  clientId: string,
  nonce: string,
  keys: JWTVerifyGetKey = googleKeys,
) {
  if (!clientId || !nonce || typeof credential !== "string" || credential.length > 8192) {
    throw new Error("Missing Google sign-in challenge");
  }
  const { payload } = await jwtVerify(credential, keys, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "sub", "email", "nonce"],
    maxTokenAge: "5m",
  });
  if (payload.nonce !== nonce || !payload.sub || typeof payload.email !== "string" ||
      payload.email_verified !== true || (payload.azp && payload.azp !== clientId)) {
    throw new Error("Invalid Google identity");
  }

  // Google can't confirm current ownership of third-party mailboxes.
  const email = payload.email.toLowerCase();
  if (!email.endsWith("@gmail.com") && !(typeof payload.hd === "string" && payload.hd)) {
    throw new Error("Use password sign-in for this email provider");
  }
  return { subject: payload.sub, email };
}

export function canLinkGoogle(
  user: { active: boolean; googleSubject: string | null } | null,
  subject: string,
) {
  return !!user?.active && (user.googleSubject === null || user.googleSubject === subject);
}
