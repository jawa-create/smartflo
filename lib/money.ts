/** Coerce to a finite number (null/undefined/NaN → 0). */
export function safeAmount(n: unknown) {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
}

/** Convert rupees to whole paisa (cents) — avoids 79999.89-style float drift. */
export function toCents(n: number) {
  return Math.round(safeAmount(n) * 100);
}

export function fromCents(c: number) {
  return c / 100;
}

/** Round to 2 decimal places using integer paisa. */
export function roundMoney(n: number) {
  return fromCents(toCents(n));
}

/** @deprecated use roundMoney for currency */
export function round2(n: number) {
  return roundMoney(n);
}

/** Sum money without floating-point drift (e.g. 30000+30000+30000 = 90000). */
export function sumAmounts(values: number[]) {
  const cents = values.reduce((s, v) => s + toCents(v), 0);
  return fromCents(cents);
}

/** Subtract one or more amounts from a base total without float drift. */
export function subtractAmounts(from: number, ...values: number[]) {
  const cents = toCents(from) - values.reduce((s, v) => s + toCents(v), 0);
  return fromCents(cents);
}

export function money(n: number) {
  const rounded = roundMoney(safeAmount(n));
  const whole = rounded === Math.floor(rounded);
  return `Rs ${rounded.toLocaleString("en-PK", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
    useGrouping: true,
  })}`;
}

/** Amount without currency prefix — for invoice line tables. */
export function moneyPlain(n: number) {
  const rounded = roundMoney(safeAmount(n));
  const whole = rounded === Math.floor(rounded);
  return rounded.toLocaleString("en-PK", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
    useGrouping: true,
  });
}

/** Tailwind class so large amounts stay on one line and align. */
export const moneyClass = "whitespace-nowrap tabular-nums";

export function invoiceStatus(paid: number, total: number) {
  if (toCents(paid) <= 0) return "unpaid";
  if (toCents(paid) >= toCents(total)) return "paid";
  return "partial";
}
