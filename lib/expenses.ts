import { roundMoney } from "@/lib/money";

export type ExpenseType = "office" | "household";

/** Kept for shipment auto-expenses and older rows. */
export const OFFICE_CATEGORIES = [
  "petrol",
  "shipments",
  "bills",
  "salary",
  "printing",
  "others",
] as const;

export const HOUSEHOLD_CATEGORIES = [
  "grocery",
  "rent",
  "gas bill",
  "electricity bill",
  "medicine",
  "fees",
  "others",
] as const;

export function categoriesFor(type: ExpenseType) {
  return type === "office" ? OFFICE_CATEGORIES : HOUSEHOLD_CATEGORIES;
}

export function labelCategory(c: string) {
  return c.replace(/\b\w/g, (m) => m.toUpperCase());
}

/** Normalize for matching (Petrol === petrol). */
export function categoryKey(c: string) {
  return c.trim().toLowerCase().replace(/\s+/g, " ");
}

/** True if the line is an amount (e.g. 12000, 12,000, 12.5). */
export function isAmountLine(raw: string) {
  const t = raw.trim().replace(/,/g, "").replace(/\s+/g, "");
  if (!t) return false;
  return /^\d+(\.\d+)?$/.test(t);
}

export function parseAmountLine(raw: string) {
  const n = Number(raw.trim().replace(/,/g, "").replace(/\s+/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export type ExpenseBlock = { category: string; amount: number; parts: number[] };

/**
 * Parse free-text expense entry. Same category name (any casing) merges amounts.
 */
export function parseExpenseBlocks(text: string): ExpenseBlock[] {
  const lines = text.split(/\r?\n/);
  const order: string[] = [];
  const displayByKey = new Map<string, string>();
  const partsByKey = new Map<string, number[]>();
  let currentKey: string | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (isAmountLine(line)) {
      const amount = parseAmountLine(line);
      if (amount == null || !currentKey) continue;
      const parts = partsByKey.get(currentKey) ?? [];
      parts.push(amount);
      partsByKey.set(currentKey, parts);
      continue;
    }

    const key = categoryKey(line);
    if (!key) continue;
    currentKey = key;
    if (!displayByKey.has(key)) {
      displayByKey.set(key, line);
      partsByKey.set(key, []);
      order.push(key);
    }
  }

  return order
    .map((key) => {
      const parts = partsByKey.get(key) ?? [];
      const amount = roundMoney(parts.reduce((s, n) => s + n, 0));
      return { category: displayByKey.get(key) ?? key, amount, parts };
    })
    .filter((b) => b.amount > 0);
}
