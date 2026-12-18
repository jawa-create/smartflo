import { compressReceiptImage } from "./compress-image";
import type { CourierReceiptParse } from "./gemini-receipt";
import { RECEIPT_CLIENT_TIMEOUT_MS, RECEIPT_UPLOAD_MAX_BYTES } from "./receipt-upload";

export async function scanReceiptPhoto(
  file: File,
  controller: AbortController,
  prepared = false,
  onPrepared?: (file: File) => void,
): Promise<{ parsed: CourierReceiptParse; seconds: string }> {
  const startedAt = performance.now();
  const { signal } = controller;
  const timeout = window.setTimeout(
    () => controller.abort(new DOMException("Scan timed out", "TimeoutError")),
    RECEIPT_CLIENT_TIMEOUT_MS,
  );
  try {
    const compressed = prepared ? file : await compressReceiptImage(file);
    signal.throwIfAborted();
    if (compressed.size > RECEIPT_UPLOAD_MAX_BYTES) {
      throw new Error("This photo is too large to scan. Use a smaller image or enter the details manually.");
    }
    onPrepared?.(compressed);
    const body = new FormData();
    body.append("file", compressed);
    const response = await fetch("/api/shipment-log/scan", { method: "POST", body, signal });
    const data = (await response.json().catch(() => null)) as (CourierReceiptParse & { error?: string }) | null;
    signal.throwIfAborted();
    if (!response.ok) {
      const message = response.status === 504
        ? "The scanner did not respond in time. Retry this slip or enter the details manually."
        : response.status === 413
          ? "This photo is too large to scan. Use a smaller image or enter the details manually."
          : "Receipt scanning is temporarily unavailable. Retry this photo or enter the details manually.";
      throw new Error(data?.error ?? message);
    }
    if (!data || (!data.trackingNumber && !data.recipientName)) {
      throw new Error("Could not read the receipt. Try a clearer photo or enter the details manually.");
    }
    return { parsed: data, seconds: ((performance.now() - startedAt) / 1000).toFixed(1) };
  } catch (error) {
    if (signal.reason?.name === "TimeoutError") {
      throw new Error("The scan took too long. Retry this photo or enter the details manually.");
    }
    if (error instanceof TypeError && !signal.aborted) {
      throw new Error("Could not scan. Check your connection or enter the details manually.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}
