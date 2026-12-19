export type AnnualKind = "sales" | "office" | "household";
export type AnnualRow = { label: string; values: (number | string | null)[]; month?: number; total?: boolean };
export type HistoricalSection = { type: AnnualKind; year: number; columns: string[]; months: AnnualRow[]; quarters: AnnualRow[]; total: AnnualRow | null };
export type AnnualTable = { heading?: string; month?: number; columns: string[]; rows: AnnualRow[] };
export type AnnualSection = { kind: AnnualKind; title: string; year: number; columns: string[]; rows: AnnualRow[]; note: string; tables?: AnnualTable[]; yearTotal?: number };
export const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function annualTotals(rows: AnnualRow[], sales = false): AnnualRow {
  const width = rows[0]?.values.length ?? 0;
  const values = Array.from({ length: width }, (_, i) => Math.round(rows.reduce((sum, row) => sum + (typeof row.values[i] === "number" ? row.values[i] as number : 0), 0) * 100) / 100);
  if (sales && width === 7) values[6] = values[0] > 0 ? values[2] / values[0] * 100 : 0;
  return { label: "TOTAL :", values, total: true };
}
