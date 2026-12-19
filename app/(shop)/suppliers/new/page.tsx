import { PageHeader } from "@/components/page-header";
import { SupplierForm } from "@/components/supplier-form";

export default function NewSupplierPage() {
  return (
    <div>
      <PageHeader title="Add supplier" />
      <SupplierForm />
    </div>
  );
}
