import type { Prisma } from "@prisma/client";

/** Always lock customer accounting before invoices, stock, or allocation writes. */
export async function lockCustomerAccounting(tx: Prisma.TransactionClient, customerId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`customer-accounting:${customerId}`}))`;
}

/** Customer ownership is immutable; callers must read invoice state again after this lock. */
export async function lockInvoiceAccounting(tx: Prisma.TransactionClient, invoiceId: string) {
  const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { customerId: true } });
  await lockCustomerAccounting(tx, invoice.customerId);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${invoiceId}`}))`;
}
