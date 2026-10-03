import { ShipmentLogForm } from "@/components/shipment-log-form";
import { COURIERS } from "@/lib/shipments";
import { toInputDate } from "@/lib/dates";

export default function NewShipmentLogPage() {
  return (
    <div>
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
