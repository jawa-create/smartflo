import { PageHeader } from "@/components/page-header";
import { ShipmentLogForm } from "@/components/shipment-log-form";
import { COURIERS } from "@/lib/shipments";
import { toInputDate } from "@/lib/dates";

export default function NewShipmentLogPage() {
  return (
    <div>
      <PageHeader title="Add parcel" subtitle="Scan receipt or enter manually" />
      <ShipmentLogForm
        mode="create"
        initial={{
          date: toInputDate(new Date()),
          recipientName: "",
          destination: "",
          courier: COURIERS[0],
          trackingNumber: "",
          webtrackCode: "",
          type: "non_cod",
          codAmount: 0,
          shippingCost: 0,
          deliveryStatus: "in_transit",
        }}
      />
    </div>
  );
}
