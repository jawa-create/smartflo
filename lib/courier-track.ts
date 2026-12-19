import type { Courier } from "@/lib/shipments";

/** Links to official courier tracking pages. */
export function courierTrackUrl(
  courier: string,
  trackingNumber: string,
): string | null {
  const cn = trackingNumber.trim();
  if (!cn) return null;

  switch (courier as Courier | string) {
    case "TCS":
      return `https://www.tcsexpress.com/track/${encodeURIComponent(cn)}`;
    case "Leopard":
      // The Pakistan tracking form does not reliably accept CN query parameters.
      return "https://pk.leopardscourier.com/tracking";
    case "Trax":
      // Sonic uses a selectize field (no reliable deep-link prefill).
      return `https://www.sonic.pk/tracking`;
    case "Daewoo":
      return "https://fastex.pk/trackingDetail/";
    case "Pakistan Post":
      return `https://ep.gov.pk/emtts/EPTrack_Live.aspx?ArticleIDz=${encodeURIComponent(cn)}`;
    default:
      return null;
  }
}

/** Courier accents used on parcel cards and the entry form. */
export function courierBrandColor(courier: string): string {
  switch (courier) {
    case "TCS":
      return "#E31837";
    case "Leopard":
      return "#E5B700";
    case "Daewoo":
      return "#0057A8";
    case "Trax":
      return "#14532D";
    case "Pakistan Post":
      return "#B91C1C";
    default:
      return "#0E2B26";
  }
}

/** Matching panels, with dark text on Leopard's yellow for readability. */
export function courierTrackingColors(courier: string) {
  const palette = {
    "Pakistan Post": { soft: "#FEF2F2", border: "#FECACA", text: "#B91C1C", strong: "#7F1D1D", buttonText: "#FFFFFF" },
    TCS: { soft: "#FFF1F2", border: "#FECDD3", text: "#BE123C", strong: "#881337", buttonText: "#FFFFFF" },
    Daewoo: { soft: "#EFF6FF", border: "#BFDBFE", text: "#0057A8", strong: "#172554", buttonText: "#FFFFFF" },
    Leopard: { soft: "#FEFCE8", border: "#FDE68A", text: "#854D0E", strong: "#422006", buttonText: "#1C1917" },
    Trax: { soft: "#F0FDF4", border: "#BBF7D0", text: "#14532D", strong: "#052E16", buttonText: "#FFFFFF" },
  };
  return { accent: courierBrandColor(courier), ...(palette[courier as keyof typeof palette] ?? palette.Trax) };
}

/** 3-step tracker (no Booked) — In transit → Out for delivery → Delivered */
export const LOG_STEPS = [
  { id: "in_transit", label: "In transit", step: 0 },
  { id: "out_for_delivery", label: "Out for delivery", step: 1 },
  { id: "delivered", label: "Delivered", step: 2 },
] as const;

/** Card status dropdown */
export const LOG_CARD_STATUSES = [
  { id: "in_transit", label: "In transit" },
  { id: "out_for_delivery", label: "Out for delivery" },
  { id: "delivered", label: "Delivered" },
  { id: "return_to_origin", label: "Return to origin" },
] as const;

export const LOG_DELIVERY_STATUSES = [
  ...LOG_CARD_STATUSES,
  { id: "booked", label: "Booked" }, // legacy only — normalised to in_transit
] as const;

export type LogDeliveryStatus = (typeof LOG_CARD_STATUSES)[number]["id"] | "unknown";

export const LOG_PENDING_STATUSES = [
  "booked",
  "in_transit",
  "out_for_delivery",
  "dispatched",
] as const;

export function normalizeLogStatus(id: string): LogDeliveryStatus {
  if (id === "unknown") return "unknown";
  if (id === "delivered") return "delivered";
  if (id === "return_to_origin") return "return_to_origin";
  if (id === "out_for_delivery") return "out_for_delivery";
  // booked / dispatched / anything else → in transit
  return "in_transit";
}

/** Step index 0–2 for the tracker */
export function logStatusStep(id: string): number {
  const n = normalizeLogStatus(id);
  if (n === "delivered") return 2;
  if (n === "out_for_delivery") return 1;
  if (n === "return_to_origin") return -1;
  return 0;
}

export function labelLogDeliveryStatus(id: string) {
  const n = normalizeLogStatus(id);
  if (n === "unknown") return "Delivery details unavailable";
  return LOG_CARD_STATUSES.find((s) => s.id === n)?.label ?? id;
}

export function statusTone(id: string): "neutral" | "good" | "warn" | "bad" {
  const n = normalizeLogStatus(id);
  if (n === "delivered") return "good";
  if (n === "return_to_origin") return "bad";
  if (n === "out_for_delivery") return "warn";
  return "neutral";
}

export function fmtShipLogDate(iso: string) {
  const p = iso.split("-");
  if (p.length < 3) return iso;
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${p[2]} ${M[+p[1] - 1]} ${p[0]}`;
}

export function titleCaseName(n: string) {
  return n.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}
