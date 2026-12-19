import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { canLinkGoogle, verifyGoogleIdentity } from "../lib/google-identity";

const keyPair = generateKeyPair("RS256");

async function verify(overrides: JWTPayload = {}) {
  const { privateKey, publicKey } = await keyPair;
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    iss: "https://accounts.google.com", aud: "smartflo-test", sub: "google-subject",
    nonce: "login-challenge", iat: now, exp: now + 300,
    email: "Staff@example.invalid", email_verified: true, hd: "example.invalid",
    ...overrides,
  }).setProtectedHeader({ alg: "RS256" }).sign(privateKey);
  return verifyGoogleIdentity(token, "smartflo-test", "login-challenge", async () => publicKey);
}

test("Google Workspace sign-in normalizes the address and keeps the stable subject", async () => {
  assert.deepEqual(await verify(), { email: "staff@example.invalid", subject: "google-subject" });
});

test("a token for another login, issuer or client is rejected", async () => {
  for (const claims of [{ nonce: "other" }, { iss: "other" }, { aud: "other" }, { azp: "other" }, { exp: 1 }]) {
    await assert.rejects(verify(claims));
  }
});

test("an unverified or third-party mailbox cannot claim a workspace account", async () => {
  await assert.rejects(verify({ email_verified: false }));
  await assert.rejects(verify({ hd: undefined }));
});

test("only an active member can link Google, and the linked subject cannot change", () => {
  assert.equal(canLinkGoogle(null, "first"), false);
  assert.equal(canLinkGoogle({ active: false, googleSubject: null }, "first"), false);
  assert.equal(canLinkGoogle({ active: true, googleSubject: null }, "first"), true);
  const linked = { active: true, googleSubject: "first" };
  assert.equal(canLinkGoogle(linked, "first"), true);
  assert.equal(canLinkGoogle(linked, "second"), false);
});
