import { PageHeader } from "@/components/page-header";
import { QuotationForm } from "@/components/quotation-form";
import { getNextQuotationNumber } from "@/actions/quotations";

export const dynamic = "force-dynamic";

export default async function NewQuotationPage() {
  const suggested = await getNextQuotationNumber();
  return (
    <div>
      <PageHeader
        title="New custom invoice"
        subtitle="Free-text client and products — does not touch stock"
      />
      <QuotationForm
        mode="create"
        suggestedNumber={suggested.display}
        numberDigits={suggested.digits}
      />
    </div>
  );
}
