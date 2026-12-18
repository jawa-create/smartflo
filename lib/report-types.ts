import { getAllOwnerSources, labelOwnerSource } from "@/lib/product-sources";

export type ReportTypeOption = { id: string; label: string; owner?: string };

export function ownerToReportId(owner: string) {
  if (owner === "Company") return "profit-company";
  const slug = owner.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `profit-owner-${slug}`;
}

export async function getReportTypes(): Promise<ReportTypeOption[]> {
  const owners = await getAllOwnerSources();
  const ownerReports: ReportTypeOption[] = owners.map((owner) => ({
    id: ownerToReportId(owner),
    label: `${labelOwnerSource(owner)} products profit`,
    owner,
  }));

  return [
    { id: "sales", label: "Sales" },
    { id: "stock", label: "Stock" },
    { id: "expiry", label: "Expiry" },
    { id: "low", label: "Low stock" },
    { id: "profit", label: "Profit (all)" },
    ...ownerReports,
    { id: "credit", label: "Pending payments" },
    { id: "cod", label: "Parcel COD collections" },
    { id: "cod-history", label: "Previous invoice-linked COD history" },
    { id: "customers", label: "Customers" },
    { id: "product-sales", label: "Products by sales" },
    { id: "product-profit", label: "Products by profit" },
    { id: "sources", label: "Order sources" },
    { id: "cities", label: "Sales by city" },
    { id: "shipments", label: "Shipments" },
    { id: "office", label: "Office expenses" },
    { id: "household", label: "Household expenses" },
    { id: "expenses", label: "All expenses" },
  ];
}
