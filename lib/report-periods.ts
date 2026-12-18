export const REPORT_START = new Date("2026-09-01T00:00:00+05:00");
export const REPORT_TIME_ZONE = "Asia/Karachi";
export function monthKey(date: Date | string) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: REPORT_TIME_ZONE, year: "numeric", month: "2-digit" }).formatToParts(new Date(date));
  return `${parts.find(p => p.type === "year")!.value}-${parts.find(p => p.type === "month")!.value}`;
}
export function monthBounds(key: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) throw new Error("Invalid month");
  const [year, month] = key.split("-").map(Number);
  return { gte: new Date(Date.UTC(year, month - 1, 1, -5)), lt: new Date(Date.UTC(year, month, 1, -5)) };
}
export function isShipmentCategory(category: string) {
  return ["shipment", "shipments"].includes(category.trim().toLowerCase());
}
export function isAutoShipmentExpense(sourceKey: string | null) {
  return !!sourceKey?.startsWith("shipment-log:");
}
