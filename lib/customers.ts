import { addMonths } from "@/lib/dates";

export type CustomerLifecycle = "new" | "old";

/** Effective lifecycle at a point in time (invoice date or today). */
export function customerLifecycleAt(
  customer: { newUntil: Date | string | null | undefined },
  at: Date = new Date(),
): CustomerLifecycle {
  if (!customer.newUntil) return "old";
  const until = new Date(customer.newUntil);
  return at.getTime() < until.getTime() ? "new" : "old";
}

export function labelCustomerLifecycle(life: CustomerLifecycle) {
  return life === "new" ? "New" : "Old";
}

export function newCustomerUntilFrom(now = new Date()) {
  return addMonths(now, 2);
}

/** On save: old clears window; new keeps existing future window or starts 2 months. */
export function resolveNewUntilOnSave(opts: {
  segment: CustomerLifecycle;
  previousNewUntil?: Date | string | null;
  now?: Date;
}) {
  const now = opts.now ?? new Date();
  if (opts.segment === "old") return null;
  const prev = opts.previousNewUntil ? new Date(opts.previousNewUntil) : null;
  if (prev && prev.getTime() > now.getTime()) return prev;
  return newCustomerUntilFrom(now);
}
