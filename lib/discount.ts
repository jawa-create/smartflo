import { round2, safeAmount } from "./money";

/** Spread invoice discount across product lines (excludes delivery charge). */
export function netLineRevenue(lineTotal: number, subtotal: number, discount: number) {
  const st = safeAmount(subtotal);
  const disc = safeAmount(discount);
  const lt = safeAmount(lineTotal);
  if (st <= 0) return 0;
  const net = Math.max(0, st - disc);
  return round2(lt * (net / st));
}
