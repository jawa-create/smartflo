import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { parseCourierReceiptImage, ReceiptScanError } from "@/lib/gemini-receipt";
import { RECEIPT_UPLOAD_MAX_BYTES } from "@/lib/receipt-upload";

export const maxDuration = 60;

/** Lightweight warm-up so the first capture does not pay the cold-start cost. */
export async function GET() {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return NextResponse.json({ error: "Receipt scanning is unavailable. You can enter the parcel details manually." }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose a photo first" }, { status: 400 });
  }
  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "Upload a photo (JPEG or PNG)" }, { status: 400 });
  }
  if (file.size > RECEIPT_UPLOAD_MAX_BYTES) {
    return NextResponse.json({ error: "This photo is too large. Use a smaller image and try again." }, { status: 413 });
  }

  const startedAt = performance.now();
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = await parseCourierReceiptImage(buffer, file.type, req.signal);
    return NextResponse.json(parsed, {
      headers: { "Server-Timing": `scan;dur=${Math.round(performance.now() - startedAt)}` },
    });
  } catch (error) {
    if (error instanceof ReceiptScanError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Could not complete the scan. Try again or enter the details manually." }, { status: 502 });
  }
}
