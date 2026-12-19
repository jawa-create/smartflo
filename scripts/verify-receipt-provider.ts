import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCourierReceiptImage, RECEIPT_SCAN_MODEL } from "../lib/gemini-receipt";

async function verify() {
  const image = readFileSync(new URL("./fixtures/fictional-tcs-receipt.jpg", import.meta.url));
  const parsed = await parseCourierReceiptImage(image, "image/jpeg");
  assert.equal(parsed.courier, "TCS", "Fictional receipt courier");
  assert.equal(parsed.trackingNumber, "000000888111", "Fictional receipt tracking ID");
  assert.equal(parsed.type, "cod", "Fictional receipt parcel type");
  assert.equal(parsed.codAmount, 5500, "Fictional receipt COD amount");
  assert.equal(parsed.shippingCost, 390, "Fictional receipt shipping charges");
  console.info("SmartFlo fictional receipt scan passed", RECEIPT_SCAN_MODEL);
}

if (process.env.VERCEL_ENV === "production" || process.argv.includes("--verify")) {
  verify().catch((error: unknown) => {
    console.error("SmartFlo fictional receipt verification failed.", error instanceof Error ? error.message : "");
    process.exitCode = 1;
  });
}
