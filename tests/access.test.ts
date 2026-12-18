import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";
import { COOKIE, signSession } from "../lib/token";

const origin = "http://localhost:3000";

test("the login page and app icons load before sign-in", async () => {
  for (const path of ["/login", "/icon-192.png", "/manifest.webmanifest"]) {
    const response = await proxy(new NextRequest(origin + path));
    assert.equal(response.status, 200);
  }
});

test("workspace pages require a session even when their path contains a dot", async () => {
  for (const path of ["/stock", "/customers/branch.one", "/reports"]) {
    const response = await proxy(new NextRequest(origin + path));
    assert.equal(response.status, 307);
    const target = new URL(response.headers.get("location")!);
    assert.equal(target.pathname, "/login");
    assert.equal(target.searchParams.get("next"), path);
  }
});

test("sign-in requires a dedicated secret and a valid session permits access", async (t) => {
  const previous = process.env.SMARTFLO_AUTH_SECRET;
  t.after(() => {
    if (previous === undefined) delete process.env.SMARTFLO_AUTH_SECRET;
    else process.env.SMARTFLO_AUTH_SECRET = previous;
  });
  const account = { sub: "test", role: "staff" as const, name: "Test", email: "test@example.invalid" };
  process.env.SMARTFLO_AUTH_SECRET = "replace-with-" + "x".repeat(32);
  await assert.rejects(signSession(account), /SMARTFLO_AUTH_SECRET/);

  process.env.SMARTFLO_AUTH_SECRET = randomBytes(32).toString("hex");
  const request = new NextRequest(origin + "/stock");
  request.cookies.set(COOKIE, await signSession(account));
  assert.equal((await proxy(request)).status, 200);
  process.env.SMARTFLO_AUTH_SECRET = randomBytes(32).toString("hex");
  assert.equal((await proxy(request)).status, 307);
});
