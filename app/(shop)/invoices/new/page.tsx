import { InvoiceForm } from "@/components/invoice-form";
import { PageHeader } from "@/components/page-header";
import { toInputDate } from "@/lib/dates";
import { getShopSettings } from "@/lib/shop-settings";
import { getNextInvoiceNumberDisplay } from "@/lib/numbers";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage() {
  const [settings, invoiceNo] = await Promise.all([
    getShopSettings(),
    getNextInvoiceNumberDisplay(),
  ]);
  return (
    <div>
      <PageHeader title="New invoice" subtitle="Search → qty → save" />
      <InvoiceForm
        warningDays={settings?.expiryWarningDays ?? 180}
        suggestedInvoiceNo={invoiceNo.display}
        defaultDate={toInputDate(new Date())}
      />
    </div>
  );
}
