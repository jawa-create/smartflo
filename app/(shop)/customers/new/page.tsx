import { PageHeader } from "@/components/page-header";
import { CustomerForm } from "@/components/customer-form";

export default function NewCustomerPage() {
  return (
    <div>
      <PageHeader title="Add customer" />
      <CustomerForm />
    </div>
  );
}
