import Link from "next/link";
import { notFound } from "next/navigation";
import { EditInvoiceForm } from "@/components/edit-invoice-form";
import { PageHeader } from "@/components/page-header";
import { startOfDay, toInputDate } from "@/lib/dates";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [inv, settings, digits] = await Promise.all([
    prisma.invoice.findUnique({
      where: { id },
      include: {
        customer: true,
        lines: {
          include: {
            product: { include: { batches: true } },
            returnLines: { take: 1 },
          },
        },
      },
    }),
    prisma.shopSettings.findUnique({ where: { id: "default" } }),
    getInvoiceNumberDigits(),
  ]);
  if (!inv) notFound();

  const hasReturns = inv.lines.some((l) => l.returnLines.length > 0);
  const invLabel = formatInvoiceNumber(inv.number, digits);
  const today = startOfDay();

  if (hasReturns) {
    return (
      <div className="space-y-4">
        <PageHeader title={`Edit ${invLabel}`} subtitle={inv.customer.name} />
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
          This invoice has a sales return, so lines cannot be edited. Undo the return first, or create a
          new invoice.
        </div>
        <Link
          href={`/invoices/${inv.id}`}
          className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white"
        >
          Back to invoice
        </Link>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title={`Edit ${invLabel}`} subtitle="Change products, qty, or prices" />
      <EditInvoiceForm
        invoiceId={inv.id}
        invoiceLabel={invLabel}
        customerName={inv.customer.name}
        warningDays={settings?.expiryWarningDays ?? 180}
        initialDate={toInputDate(inv.date)}
        initialDiscount={inv.discount}
        initialDeliveryCharge={inv.deliveryCharge}
        initialOrderSource={inv.orderSource}
        initialPaidAmount={inv.paidAmount}
        initialStatus={inv.status}
        initialPaymentCategory={inv.paymentCategory}
        initialLines={inv.lines.map((l) => {
          const live = l.product.batches.filter((b) => b.qtyOnHand > 0 && b.expiryDate >= today);
          const onHand = live.reduce((s, b) => s + b.qtyOnHand, 0);
          const nearest = live.sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime())[0];
          return {
            productId: l.productId,
            name: l.product.name,
            unit: l.product.unit,
            salePrice: l.product.salePrice,
            defaultCost: l.product.defaultCost,
            qty: l.qty,
            freeQty: l.freeQty,
            unitPrice: l.unitPrice,
            nearestExpiry: nearest?.expiryDate?.toISOString() ?? null,
            // Current shelf stock + qty already on this invoice (restored on save).
            stockAvailable: onHand + l.qty,
          };
        })}
      />
    </div>
  );
}
