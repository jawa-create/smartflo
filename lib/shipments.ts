export const ORDER_SOURCES = [
  "WhatsApp",
  "Website",
  "Instagram",
] as const;

export type OrderSource = (typeof ORDER_SOURCES)[number];

export const COURIERS = ["TCS", "Leopard", "Daewoo", "Trax", "Pakistan Post"] as const;

export type Courier = (typeof COURIERS)[number];

export const DELIVERY_STATUSES = [
  { id: "in_transit", label: "In transit" },
  { id: "dispatched", label: "Dispatch to" },
  { id: "out_for_delivery", label: "Out for delivery" },
  { id: "delivered", label: "Delivered" },
  { id: "return_to_origin", label: "Return to origin" },
] as const;

export const COD_PAYMENT_STATUSES = [
  { id: "pending", label: "Pending" },
  { id: "received", label: "Received" },
] as const;

export function labelDeliveryStatus(id: string) {
  return DELIVERY_STATUSES.find((s) => s.id === id)?.label ?? id;
}

export function labelPaymentStatus(id: string, type: string) {
  if (type !== "cod") return "—";
  return COD_PAYMENT_STATUSES.find((s) => s.id === id)?.label ?? id;
}

export function labelShipmentType(type: string) {
  return type === "cod" ? "COD" : type === "non_cod" ? "Non-COD" : type;
}

export function isReturnedShipment(s: { deliveryStatus: string }) {
  return s.deliveryStatus === "return_to_origin";
}

/** Latest active COD record; returned records no longer contribute to pending collections. */
export function activeShipment<T extends { deliveryStatus: string; createdAt?: Date | string; date?: Date | string }>(
  shipments: T[] | null | undefined,
): T | null {
  if (!shipments?.length) return null;
  const active = shipments.filter((s) => !isReturnedShipment(s));
  if (!active.length) return null;
  return active.sort((a, b) => {
    const ta = new Date(a.createdAt ?? a.date ?? 0).getTime();
    const tb = new Date(b.createdAt ?? b.date ?? 0).getTime();
    return tb - ta;
  })[0];
}

export function isActiveCodShipment(s: { type: string; deliveryStatus: string }) {
  return s.type === "cod" && !isReturnedShipment(s);
}

export function isCodPendingShipment(s: {
  type: string;
  deliveryStatus: string;
  paymentStatus: string;
}) {
  return isActiveCodShipment(s) && s.paymentStatus === "pending";
}
