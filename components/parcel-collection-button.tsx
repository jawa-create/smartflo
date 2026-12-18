"use client";
import { Check, Undo2 } from "lucide-react";
import { useState, useTransition } from "react";
import { updateParcelCollection } from "@/actions/shipment-log";

export function ParcelCollectionButton({ id, paymentStatus, returned = false, appearance = "default" }: { id: string; paymentStatus: string; returned?: boolean; appearance?: "default" | "cod" }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const received = paymentStatus === "received";
  if (returned && !received) return null;
  return <div className={appearance === "cod" ? "cod-collection-control" : "mt-3"}>
    <button type="button" disabled={busy} className={appearance === "cod" ? "button secondary" : "min-h-11 w-full rounded-xl bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-50"}
      onClick={() => start(async () => {
        setError(null);
        try {
          const response = await updateParcelCollection(id, received ? "pending" : "received");
          if (response.error) setError(response.error);
        } catch { setError("Could not save. Check your connection and try again."); }
      })}>{appearance === "cod" ? (received ? <Undo2 size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />) : null}{busy ? "Saving…" : received ? appearance === "cod" ? "Reverse received" : "Correct back to Pending" : "Mark received"}</button>
    {error ? <p role="alert" className={appearance === "cod" ? "collection-error" : "mt-2 text-sm text-red-700"}>{error}</p> : null}
  </div>;
}
