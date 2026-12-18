"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createShipmentForInvoice } from "@/actions/shipments";
import { COURIERS } from "@/lib/shipments";
import { ErrorText, Label, fieldClass, PrimaryButton } from "@/components/ui";

export function AddShipmentForm({
  invoiceId,
  defaultCodAmount,
}: {
  invoiceId: string;
  defaultCodAmount: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [courier, setCourier] = useState<(typeof COURIERS)[number]>("TCS");
  const [codAmount, setCodAmount] = useState(defaultCodAmount);

  function save() {
    start(async () => {
      setError(null);
      const res = await createShipmentForInvoice(invoiceId, {
        type: "cod",
        courier,
        codAmount,
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-emerald-900/5">
      <p className="font-semibold">Add COD record</p>
      <div>
        <Label>Courier</Label>
        <select
          className={fieldClass}
          value={courier}
          onChange={(e) => setCourier(e.target.value as (typeof COURIERS)[number])}
        >
          {COURIERS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <>
        <div>
          <Label>COD amount</Label>
          <input
            className={fieldClass}
            type="number"
            min={0}
            value={codAmount}
            onChange={(e) => setCodAmount(Number(e.target.value))}
          />
        </div>
      </>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton type="button" disabled={pending} onClick={save}>
        {pending ? "Saving…" : "Save COD record"}
      </PrimaryButton>
    </div>
  );
}
