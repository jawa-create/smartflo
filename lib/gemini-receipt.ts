import { receiptContacts, RECEIPT_SCHEMA, CROPPED_RECEIPT_RULES } from "./receipt-parties";
import { COURIERS, type Courier } from "@/lib/shipments";
import { parseDdMmYyyy, parseInputDate, toInputDate, startOfDay } from "@/lib/dates";
import { roundMoney, safeAmount } from "@/lib/money";
import { RECEIPT_MODEL_TIMEOUT_MS } from "./receipt-upload";

export type CourierReceiptParse = {
  date: string | null;
  recipientName: string;
  destination: string;
  courier: Courier | "";
  trackingNumber: string;
  webtrackCode: string;
  type: "cod" | "non_cod";
  codAmount: number;
  shippingCost: number;
  warnings: string[];
};

const PROMPT = `Extract fields from a Pakistani courier receipt photo (including handwritten Pakistan Post slips).
Return JSON only:
{
  "date": "DDMMYYYY" or null,
  "receiver": {"section": string, "name": string, "city": string},
  "sender": {"section": string, "name": string, "city": string},
  "courier": "TCS" | "Trax" | "Daewoo" | "Leopard" | "Pakistan Post" | "",
  "trackingNumber": string[] (one printed character per array element),
  "webtrackCode": string,
  "type": "cod" | "non_cod",
  "codAmount": number,
  "shippingCost": number,
  "codAmountLabel": string,
  "shippingCostLabel": string
}

${CROPPED_RECEIPT_RULES}
PHOTO ORIENTATION AND SMALL TEXT:
- The receipt may be sideways or upside down and surrounded by a large table/background. Read the printed text in its upright orientation, regardless of the photo orientation. Inspect the receipt itself, including its small amount grid, before declaring a field missing.
- Read the COD field and shipping field independently. A readable name or tracking number does not mean the amount grid is empty. Commas in printed money are thousands separators: 18,750 means 18750, not 18.75.
- Daewoo thermal Cash-On-Delivery slips put a compact amount grid to the RIGHT of the tracking number/date when upright. Its first money row is COD Amount, followed by Service Charges, G.S.T and Insurance. WTC COD is a separate four-digit access code in the left half of that grid. Read across each labelled row; never take a value from the row above or below.
- For that layout, a positive printed COD Amount makes the shipment COD even if the field is small/faint. Example: COD Amount 18,750, Service Charges 410, G.S.T 57, WTC COD 6092 => codAmount 18750, shippingCost 410, webtrackCode "6092", type "cod". Total Payment to Collect may corroborate the COD field but is never a substitute for reading it. Do not add G.S.T to Service Charges.
- Recheck the amount grid before returning non_cod or an unreadable amount. If still unreadable, leave the label empty for manual review; never invent a zero printed on the receipt.

RECEIVER LAYOUTS:
- Read only the Receiver / Consignee block, never Sender / Shipper. Daewoo Booking Slip / Sales Tax Invoice places Sender above Receiver; the bottom Receiver block is the customer. Leopards Detailed Customer Copy uses "To" for the receiver and "From" for the sender. Read the destination city from Destination or the receiver address, never Origin.

DATE (critical — Pakistan uses day/month/year):
- Read the booking date in its printed format. DD/MM/YYYY (or DD-MM-YYYY): 02/10/2026 means 2 October 2026, NOT January 10.
- TCS and Trax can print YYYY-MM-DD: 2026-10-05 means 5 October 2026. Leopards can print Book Date as M/D/YYYY: 8/25/2026 means 25 August 2026.
- Return date as 8 digits DDMMYYYY only (no slashes). Example: 2 Oct 2026 → "02102026".
- Follow the printed format above; do not assume US month/day order for an ambiguous date. Return DDMMYYYY, never YYYY-MM-DD.

Courier identity (read logo / brand text carefully):
- Pakistan Post / Pak Post / Post Office / Pakistan postal RP-51 registered parcel slip → Pakistan Post. Prioritize the PRINTED complete alphanumeric Article / Tracking ID (for example VPP15879324), never a handwritten amount or the large receipt serial number. Keep letters and digits in their printed order. Other handwritten details may be missing: return empty strings/null rather than guessing. Only an explicitly labeled COD / value-payable collection amount is COD; Postage, Registration Fee, Insurance Fee, Amount insured and Total postage are NOT COD. Leave uncertain fees and amounts 0 and warn for manual completion.
- "TCS" or "TCS Express" → TCS. Tracking is labeled CN: (digits).
- "TRAX" or "SONIC" logo/text → Trax. Tracking is Airway Bill Number (long digits). Do NOT call Trax TCS.
- "Daewoo" / "Fastex" → Daewoo.
- "Leopard" → Leopard.

Tracking:
- Transcribe the COMPLETE tracking string character by character, including EVERY leading zero and every repeated digit. Return trackingNumber as an ARRAY with ONE printed character per element: a printed 000123 becomes ["0","0","0","1","2","3"]. The app joins the characters. This applies to every courier and letter prefix. Never shorten a run of zeros or repeated digits, and never reconstruct unreadable digits. Check each character against the printed CN before returning.
- For any tracking number that starts with zeros, locate the first non-zero character, then count the printed zero glyphs before it one by one, from right to left. Verify that the returned array contains exactly that many leading zero elements before the first non-zero character. Never pad to a standard length.
- Prefer CN / Airway Bill / Consignment number / Tracking # only (copy every printed character). Preserve leading zeros and letter prefixes; never use a barcode, receipt ID, invoice number, NTN or account number instead of the tracking field.
- webtrackCode: ONLY for Daewoo/Fastex — read the 4-digit WTC COD / WT COD / WT code / W.T Code (remove formatting commas, e.g. 5,293 → "5293"), or the handwritten code if the printed code is absent. These are tracking-access codes, NEVER money or COD amounts. Empty string if missing or not Daewoo.

AMOUNTS (critical — copy the specified printed values; NEVER calculate or add/subtract taxes):
- codAmountLabel and shippingCostLabel must be the printed field labels beside the chosen amounts. Empty string when that field is missing or unreadable; its amount must then be 0. Do not guess.
- TCS: codAmount = gross "Cod Value" / "Total COD Amount" / "COD Amount" BEFORE tax deductions. NEVER use "COD Amount After Tax", withholding tax, income tax, or shipment value. shippingCost = printed "TOTAL" in "Payment Details", with no further additions. Example: Cod Value 5500, COD Amount After Tax 5280, Payment Details TOTAL 390 → codAmount 5500, shippingCost 390.
- Daewoo/Fastex has TWO receipt layouts. Older thermal COD slip: codAmount = printed "COD Amount" and shippingCost = printed "Service Charges" only, excluding GST/insurance. Booking Slip / Sales Tax Invoice layout: codAmount = printed "C.O.D Charges" / "COD Charges" and shippingCost = printed "Grand Total" (already includes Sales Tax); NEVER use Sub Total or add tax again. If Grand Total is present on that invoice layout, use it rather than an individual charge. A COD value of 0 or 1 (including 1.00) means non_cod with codAmount 0. NEVER put WTC COD / WT COD / W.T Code, handwriting, CN, Declared Value, or "Total Payment to Collect" into codAmount. Old example: WTC COD 3120, COD Amount 1, Service Charges 369, GST 51 → webtrackCode "3120", non_cod, codAmount 0, shippingCost 369. New example: W.T Code 5,293, C.O.D Charges 0, Sub Total 189, Sales Tax 31, Grand Total 220 → webtrackCode "5293", non_cod, codAmount 0, shippingCost 220.
- Trax/Sonic: codAmount = printed "Collection Amount" ONLY. shippingCost = printed "Total Charges" ONLY, not "Service Charges" or "Charges With Discount"; never add GST, flyer charges, SMS, packaging or insurance to Total Charges. "Payment Mode: Cash" only describes paying the courier fee and does not establish COD. Example: Collection Amount 1250, Service Charges 301.72, GST 48.28, Total Charges 350 → codAmount 1250, shippingCost 350.
- Leopards has TWO receipt layouts. COD receipt: codAmount = printed "Total COD Amount" and shippingCost = printed "Total Leopards Charges" / "Total Leopard Charges". Detailed Customer Copy: shippingCost = printed "Payable Amount" (the final shipping amount); never use Rate or Net Amount and never add PRA Sales Tax, GST, fuel, VAS or insurance again. "Val Declared" / declared value is NOT COD; if no explicit COD amount is printed, return non_cod and codAmount 0. Old example: Total COD Amount 3250, Total Rate 220, Net Amount 224, Total Leopards Charges 260 → codAmount 3250, shippingCost 260. New example: Val Declared 10000, Net Amount 1250, PRA Sales Tax 200, Payable Amount 1450, no COD field → non_cod, codAmount 0, shippingCost 1450.
- Shipment Value / Insured / Declared Value, weight, pieces, account numbers and WT codes are NOT COD amounts.
- If no explicit readable COD / Collection Amount, type must be non_cod and codAmount 0. Otherwise a positive COD amount means type cod, except the Daewoo value 1 rule above.
- Small COD values and COD equal to shipping charges are valid; do not replace them with shipping fees.

receiver.name = Consignee name (receiver), not shipper.
receiver.city = destination city only (e.g. Lahore, Rawalpindi, Multan) from ORG-DEST / Destination / consignee address city. Empty string if unknown.`;

function normalizeCourier(raw: unknown): Courier | "" {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (!s) return "";
  if (/pakistan\s*post|pak\s*post|post\s*office/.test(s)) return "Pakistan Post";
  if (s.includes("trax") || s.includes("sonic")) return "Trax";
  if (s.includes("tcs")) return "TCS";
  if (s.includes("daewoo") || s.includes("fastex")) return "Daewoo";
  if (s.includes("leopard")) return "Leopard";
  const hit = COURIERS.find((c) => c.toLowerCase() === s);
  return hit ?? "";
}

function normalizeWebtrack(raw: unknown): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 4) return digits;
  if (digits.length > 4 && digits.length <= 6) return digits.slice(-4);
  return "";
}

// Keep legacy callers compatible; new scans supply printed labels for both amounts.
const RECEIPT_AMOUNT_LABELS: Record<Courier, { cod: string[]; shipping: string[] }> = {
  "Pakistan Post": { cod: ["codamount", "collectionamount", "valuepayableamount"], shipping: ["postage", "totalpostage"] },
  TCS: { cod: ["codvalue", "totalcodamount", "codamount"], shipping: ["total", "paymentdetailstotal"] },
  Daewoo: { cod: ["codamount", "codcharges"], shipping: ["servicecharges", "grandtotal"] },
  Trax: { cod: ["collectionamount"], shipping: ["totalcharges"] },
  Leopard: { cod: ["totalcodamount"], shipping: ["totalleopardscharges", "totalleopardcharges", "payableamount"] },
};

function hasExpectedAmountLabel(raw: unknown, courier: Courier | "", field: "cod" | "shipping"): boolean {
  if (raw === undefined || !courier) return true;
  const label = String(raw ?? "").toLowerCase().replace(/[^a-z]/g, "");
  return RECEIPT_AMOUNT_LABELS[courier][field].includes(label);
}

/** Parse AI date as DDMMYYYY (PK). Fall back to ISO only if clearly recent. */
function normalizeReceiptDate(raw: unknown, warnings: string[]): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const s = String(raw).trim();

  // Preferred: DDMMYYYY / DD/MM/YYYY
  let d = parseDdMmYyyy(s);

  // If model still returned YYYY-MM-DD, re-read as day/month swap when needed
  if (!d) {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (iso) {
      const yyyy = Number(iso[1]);
      const a = Number(iso[2]);
      const b = Number(iso[3]);
      // Prefer treating as YYYY-DD-MM mis-encode? No — model meant YYYY-MM-DD.
      // Try both (month,day) and (day,month) and pick the one closer to today.
      const asYmd = parseInputDate(s);
      const asYdm = makeFromParts(b, a, yyyy); // swapped
      d = pickCloserToToday(asYmd, asYdm);
    }
  }

  if (!d) {
    warnings.push("Could not read date — set it as DD/MM/YYYY.");
    return null;
  }

  const today = startOfDay(new Date());
  const diffDays = Math.round((startOfDay(d).getTime() - today.getTime()) / 86400000);
  if (diffDays < -90 || diffDays > 3) {
    warnings.push("Date looked far from today — check DD/MM/YYYY on the slip.");
    return null;
  }
  return toInputDate(d);
}

function makeFromParts(day: number, month: number, year: number): Date | null {
  return parseDdMmYyyy(
    `${String(day).padStart(2, "0")}${String(month).padStart(2, "0")}${year}`,
  );
}

function pickCloserToToday(a: Date | null, b: Date | null): Date | null {
  if (a && !b) return a;
  if (b && !a) return b;
  if (!a || !b) return null;
  const t = startOfDay(new Date()).getTime();
  const da = Math.abs(startOfDay(a).getTime() - t);
  const db = Math.abs(startOfDay(b).getTime() - t);
  return da <= db ? a : b;
}

export function normalizeCourierReceiptParse(raw: unknown): CourierReceiptParse {
  const warnings: string[] = [];
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const date = normalizeReceiptDate(o.date, warnings);

  const contacts = receiptContacts(o, warnings);
  const recipientName = contacts.recipientName;
  if (!recipientName) warnings.push("Recipient name not found — type it in.");

  let destination = String(contacts.destination)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

  const courier = normalizeCourier(o.courier);
  if (courier === "Daewoo") destination = destination.replace(/\s+(?:daewoo|fastex)\s*$/i, "");
  if (!courier) warnings.push("Courier not detected — pick a courier, including Pakistan Post.");

  // Character arrays avoid collapsing repeated digits during OCR. Keep old saved string parses compatible.
  const trackingCharacters = Array.isArray(o.trackingNumber)
    ? (o.trackingNumber.every((character) => typeof character === "string" && character.length === 1) ? o.trackingNumber.join("") : "")
    : String(o.trackingNumber ?? "");
  const trackingNumber = trackingCharacters
    .replace(/\s+/g, "")
    .trim();
  if (!trackingNumber) warnings.push("Tracking number not found — enter CN manually.");

  const webtrackCode = courier === "Daewoo" ? normalizeWebtrack(o.webtrackCode) : "";
  if (courier === "Daewoo" && !webtrackCode) {
    warnings.push("Daewoo needs 4-digit webtrack code (often handwritten on slip).");
  }

  if (o.codAmountLabel === "" || o.codAmountLabel === null) warnings.push("Check the COD amount against the photo — an unreadable amount is not confirmed non-COD.");

  let shippingCost = roundMoney(safeAmount(o.shippingCost));
  let codAmount = roundMoney(safeAmount(o.codAmount));

  if (!hasExpectedAmountLabel(o.codAmountLabel, courier, "cod") && codAmount > 0) {
    codAmount = 0;
    warnings.push("COD amount came from an unexpected receipt field — check the printed COD amount.");
  }
  if (!hasExpectedAmountLabel(o.shippingCostLabel, courier, "shipping")) {
    shippingCost = 0;
    warnings.push("Shipment charges could not be verified from the correct receipt field — enter them manually.");
  }
  if (courier === "Daewoo" && codAmount === 1) {
    codAmount = 0;
  }
  if (courier === "Pakistan Post") warnings.push("Pakistan Post: check the printed tracking ID; complete unclear handwritten details manually.");
  const type = codAmount > 0 ? "cod" : "non_cod";

  return {
    date,
    recipientName,
    destination,
    courier,
    trackingNumber,
    webtrackCode,
    type,
    codAmount,
    shippingCost: Math.round(shippingCost),
    warnings,
  };
}

export class ReceiptScanError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
    this.name = "ReceiptScanError";
  }
}

export const RECEIPT_SCAN_MODEL = "gemini-3.1-flash-lite";
const RECEIPT_MEDIA_RESOLUTION = "MEDIA_RESOLUTION_MEDIUM";
const RECEIPT_THINKING_CONFIG = { thinkingLevel: "minimal" };

function geminiModelsToTry(): string[] {
  // The selected model is fixed. No environment override or cached fallback.
  return [RECEIPT_SCAN_MODEL];
}

function scanFailure(status: number): ReceiptScanError {
  if (status === 429) return new ReceiptScanError("Scan limit reached. Wait a moment, then try again or enter the details manually.", 429);
  if (status === 401 || status === 403) return new ReceiptScanError("Receipt scanning is not configured correctly. Check GEMINI_API_KEY.", 503);
  if (status === 504) return new ReceiptScanError("The scan took too long. Try a clear, close-up photo or enter the details manually.", 504);
  if (status === 422) return new ReceiptScanError("Could not read the receipt. Try a clearer photo or enter the details manually.", 422);
  return new ReceiptScanError("Receipt scanning is temporarily unavailable. Try again or enter the details manually.", 503);
}

export async function parseCourierReceiptImage(
  buffer: Buffer,
  mime: string,
  signal?: AbortSignal,
): Promise<CourierReceiptParse> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new ReceiptScanError("Add GEMINI_API_KEY to enable receipt scanning on this app.", 503);

  const scanStartedAt = Date.now();
  const deadline = scanStartedAt + RECEIPT_MODEL_TIMEOUT_MS;
  const contents = [{
    role: "user",
    parts: [
      { text: PROMPT },
      { inline_data: { mime_type: mime.startsWith("image/") ? mime : "image/jpeg", data: buffer.toString("base64") }, media_resolution: { level: RECEIPT_MEDIA_RESOLUTION } },
    ],
  }];
  let lastStatus = 503;
  let rateLimited = false;
  let attempts = 0;
  for (const model of geminiModelsToTry()) {
    attempts++;
    signal?.throwIfAborted();
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw scanFailure(rateLimited ? 429 : 504);
    const timeout = AbortSignal.timeout(remaining);
    const attemptStartedAt = Date.now();
    const logFailure = (status: number) => console.warn("receipt_scan_attempt_failed", {
      model, status, elapsedMs: Date.now() - attemptStartedAt,
    });
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
          body: JSON.stringify({
            contents,
            generationConfig: {
              responseMimeType: "application/json", mediaResolution: RECEIPT_MEDIA_RESOLUTION,
              responseJsonSchema: RECEIPT_SCHEMA,
              temperature: 0,
              maxOutputTokens: 1024,
              thinkingConfig: RECEIPT_THINKING_CONFIG,
            },
          }),
        },
      );
      if (!res.ok) {
        lastStatus = res.status;
        // Consume the response safely; never return provider internals.
        await res.text();
        logFailure(res.status);
        if (res.status === 401 || res.status === 403) throw scanFailure(res.status);
        if (res.status === 429) rateLimited = true;
        continue;
      }
      const json = await res.json() as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
        promptFeedback?: { blockReason?: string };
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; totalTokenCount?: number };
      };
      if (json.promptFeedback?.blockReason) throw scanFailure(422);
      const text = json.candidates?.[0]?.content?.parts
        ?.filter((part) => !part.thought).map((part) => part.text ?? "").join("") ?? "";
      let raw: unknown;
      try {
        raw = JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim());
      } catch {
        lastStatus = 422;
        logFailure(lastStatus);
        continue;
      }
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        lastStatus = 422;
        continue;
      }
      const parsed = normalizeCourierReceiptParse(raw);
      if (!parsed.trackingNumber && !parsed.recipientName) {
        lastStatus = 422;
        continue;
      }
      console.info("receipt_scan_completed", { model, thinkingConfig: RECEIPT_THINKING_CONFIG, attempts, inputBytes: buffer.length, modelMs: Date.now()-attemptStartedAt, totalMs: Date.now()-scanStartedAt, inputTokens: json.usageMetadata?.promptTokenCount ?? null, outputTokens: json.usageMetadata?.candidatesTokenCount ?? null, thinkingTokens: json.usageMetadata?.thoughtsTokenCount ?? null, totalTokens: json.usageMetadata?.totalTokenCount ?? null });
      return parsed;
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof ReceiptScanError) throw error;
      lastStatus = timeout.aborted ? 504 : 502;
      logFailure(lastStatus);
    }
  }
  // Keep quota errors actionable for the caller's manual review flow.
  throw scanFailure(rateLimited ? 429 : lastStatus);
}
