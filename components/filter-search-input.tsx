"use client";

import { fieldClass } from "@/components/ui";

export function FilterSearchInput({
  value,
  onChange,
  placeholder,
  hint = "Type a few letters to search.",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  hint?: string;
}) {
  return (
    <div className="mb-3">
      <input
        className={fieldClass}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
      />
      {!value.trim() ? <p className="mt-1 text-xs text-[var(--muted)]">{hint}</p> : null}
    </div>
  );
}
