import { canonicalizeCity, PAKISTAN_CITIES } from "./pakistan-cities";

const citiesByLength = [...PAKISTAN_CITIES].sort((a,b)=>b.length-a.length);

/** Report dates are Pakistan calendar dates, regardless of the server timezone. */
export function reportDate(value: Date | string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid report date");
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find(p=>p.type==="year")!.value}-${parts.find(p=>p.type==="month")!.value}-${parts.find(p=>p.type==="day")!.value}`;
}

export function reportBounds(from: Date, to: Date) {
  const first = reportDate(from), last = reportDate(to);
  if (first > last) throw new Error("Report start date must be before the end date");
  return { from: new Date(`${first}T00:00:00+05:00`), to: new Date(`${last}T23:59:59.999+05:00`) };
}

/** Only the saved City field is used; customer names are never a location source. */
export function reportCity(savedCity: string) {
  const raw = savedCity.trim().replace(/\s+/g, " ");
  if (!raw) return "Unspecified";
  const first = raw.split(/[,(]/, 1)[0].trim();
  const code = first.match(/^(LHE|LHR|KHI|ISB|RWP|FSD|PSH|PEW|QTA|MUX|MUL|HYD|SKT|GRY|GJW|BWP|RYK)\b/i)?.[0];
  if (code) return canonicalizeCity(code);
  for (const city of citiesByLength) {
    if (first.toLowerCase()===city.toLowerCase() || first.toLowerCase().startsWith(city.toLowerCase()+" ")) return city;
  }
  return canonicalizeCity(first) || "Unspecified";
}

/** All rows contribute columns, including a return appearing after the first row. */
export function reportColumns(rows: Record<string, unknown>[]) {
  return [...new Set(rows.flatMap(row=>Object.keys(row)))];
}
