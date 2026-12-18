"use client";

import { CalendarDays } from "lucide-react";
import { fieldClass } from "@/components/ui";

function dayFirst(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

/** Native date picker, but always displayed as DD/MM/YYYY. */
export function DateField({
  value,
  onChange,
  label = "Date",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <span className="relative block focus-within:ring-2 focus-within:ring-teal-600/20">
      <span className={`${fieldClass} flex min-h-12 items-center justify-between gap-2 pr-3`}>
        <span className={value ? "text-emerald-950" : "text-[var(--muted)]"}>
          {dayFirst(value) || "DD/MM/YYYY"}
        </span>
        <CalendarDays size={18} className="shrink-0 text-emerald-900/45" aria-hidden="true" />
      </span>
      <input
        type="date"
        lang="en-GB"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        required
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </span>
  );
}
