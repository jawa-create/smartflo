"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteShipmentLog } from "@/actions/shipment-log";
import { SecondaryButton, ErrorText } from "@/components/ui";

export function ShipmentLogDeleteButton({ logId }: { logId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  async function remove() {
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setPending(true);
    setError(null);
    const res = await deleteShipmentLog(logId);
    setPending(false);
    if (res.error) {
      setError(res.error);
      setConfirm(false);
      return;
    }
    router.replace("/shipment-log");
  }

  return (
    <div className="space-y-2">
      <ErrorText>{error}</ErrorText>
      <SecondaryButton type="button" onClick={() => void remove()} disabled={pending} className="text-red-800 ring-red-200">
        {pending ? "Removing…" : confirm ? "Tap again to delete" : "Delete from log"}
      </SecondaryButton>
    </div>
  );
}
