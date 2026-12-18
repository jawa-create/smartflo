"use client";

import { Truck } from "lucide-react";
import { courierTrackUrl } from "@/lib/courier-track";

export function TrackShipmentButton({
  courier,
  trackingNumber,
  className = "",
}: {
  courier: string;
  trackingNumber: string;
  className?: string;
}) {
  const url = courierTrackUrl(courier, trackingNumber);
  if (!url) {
    return (
      <span className={`inline-flex items-center justify-center rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-500 ${className}`}>
        {trackingNumber.trim() ? "Tracking unavailable" : "No CN"}
      </span>
    );
  }

  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      title={`Open ${courier} tracking`}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-900 ring-1 ring-teal-900/10 ${className}`}>
      <Truck size={16} aria-hidden="true" /> Track
    </a>
  );
}
