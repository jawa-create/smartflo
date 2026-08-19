export function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function endOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export function addDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

export function addMonths(d: Date, months: number) {
  const x = new Date(d);
  x.setMonth(x.getMonth() + months);
  return x;
}

export function fmtDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Numeric date for invoices / PDFs — e.g. 16/09/2026 */
export function fmtDateNumeric(d: Date | string) {
  const x = new Date(d);
  const dd = String(x.getDate()).padStart(2, "0");
  const mm = String(x.getMonth() + 1).padStart(2, "0");
  const yyyy = x.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/** ASCII range for PDFs (Helvetica cannot draw Unicode arrows). */
export function formatReportRange(from: string, to: string) {
  const a = parseInputDate(from);
  const b = parseInputDate(to);
  if (!a || !b) return `${from} to ${to}`;
  return `${fmtDate(a)} to ${fmtDate(b)}`;
}

export function toInputDate(d: Date | string) {
  const x = new Date(d);
  const yyyy = x.getFullYear();
  const mm = String(x.getMonth() + 1).padStart(2, "0");
  const dd = String(x.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function parseInputDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Pakistani receipt dates: day-month-year.
 * Accepts DDMMYYYY, DD/MM/YYYY, DD-MM-YYYY (also D/M/YYYY).
 */
export function parseDdMmYyyy(value: string): Date | null {
  const s = value.trim();
  if (!s) return null;

  const compact = s.replace(/\D/g, "");
  if (compact.length === 8) {
    return makeLocalDate(
      Number(compact.slice(0, 2)),
      Number(compact.slice(2, 4)),
      Number(compact.slice(4, 8)),
    );
  }

  const slash = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(s);
  if (slash) {
    return makeLocalDate(Number(slash[1]), Number(slash[2]), Number(slash[3]));
  }

  return null;
}

function makeLocalDate(day: number, month: number, year: number): Date | null {
  if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) return null;
  if (year < 2020 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return d;
}

/** Display as DD/MM/YYYY */
export function fmtDateDdMmYyyy(d: Date | string) {
  const x = new Date(d);
  const dd = String(x.getDate()).padStart(2, "0");
  const mm = String(x.getMonth() + 1).padStart(2, "0");
  const yyyy = x.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function daysUntil(d: Date | string) {
  const ms = startOfDay(new Date(d)).getTime() - startOfDay().getTime();
  return Math.round(ms / 86400000);
}

export function monthRange(offset = 0) {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const to = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return { from: toInputDate(from), to: toInputDate(to) };
}

/** Last 7 days including today (today + previous 6 days). */
export function weekRange() {
  const now = startOfDay();
  return { from: toInputDate(addDays(now, -6)), to: toInputDate(now) };
}

export function todayRange() {
  const t = toInputDate(new Date());
  return { from: t, to: t };
}
