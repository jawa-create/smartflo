const paymentDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Business date, including the hours when Pakistan and UTC are on different days. */
export function paymentDateInput(now = new Date()) {
  return paymentDateFormatter.format(now);
}

/** Store the selected calendar day at Pakistan noon, without timezone-dependent rollover. */
export function parsePaymentDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00+05:00`);
  if (!Number.isFinite(date.getTime()) || paymentDateInput(date) !== value) return null;
  return date;
}
