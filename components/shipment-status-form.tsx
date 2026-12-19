"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateCodPayment } from "@/actions/shipments";
import { COD_PAYMENT_STATUSES } from "@/lib/shipments";
import { ErrorText, Label, fieldClass } from "@/components/ui";

export function ShipmentStatusForm({
  shipmentId,
  paymentStatus,
}: {
  shipmentId: string;
  paymentStatus: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [payment, setPayment] = useState(paymentStatus);

  function save() {
    start(async () => {
      setError(null);
      const res = await updateCodPayment(shipmentId, payment);
      if (res.error) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-emerald-900/5">
      <div>
        <Label>COD payment status</Label>
        <select disabled={pending} className={fieldClass} value={payment} onChange={(e) => setPayment(e.target.value)}>
          {COD_PAYMENT_STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <ErrorText>{error}</ErrorText>
      <button
        type="button"
        disabled={pending}
        onClick={save}
        className="w-full rounded-xl bg-teal-700 py-3 font-semibold text-white disabled:opacity-50"
      >
        {pending ? "Saving…" : "Update COD payment"}
      </button>
    </div>
  );
}
