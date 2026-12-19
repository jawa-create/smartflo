"use client";

import { useMemo, useRef, useState } from "react";
import { canonicalizeCity, matchCities } from "@/lib/pakistan-cities";
import { fieldClass } from "@/components/ui";

export function CityInput({
  name,
  defaultValue = "",
  value,
  onChange,
  placeholder = "Start typing city",
  required,
}: {
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (city: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  const [inner, setInner] = useState(defaultValue);
  const city = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const blurTimer = useRef<number | null>(null);

  const matches = useMemo(() => matchCities(city), [city]);
  const showList = open && city.trim().length > 0 && matches.length > 0;

  function setCity(next: string) {
    if (value === undefined) setInner(next);
    onChange?.(next);
  }

  function pick(cityName: string) {
    setCity(cityName);
    setOpen(false);
    setActive(0);
  }

  function snap() {
    const canonical = canonicalizeCity(city);
    if (canonical !== city) setCity(canonical);
    setOpen(false);
  }

  return (
    <div className="relative">
      <input
        className={fieldClass}
        name={name}
        autoComplete="off"
        placeholder={placeholder}
        required={required}
        value={city}
        onChange={(e) => {
          setCity(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => {
          if (blurTimer.current) window.clearTimeout(blurTimer.current);
          if (city.trim()) setOpen(true);
        }}
        onBlur={() => {
          blurTimer.current = window.setTimeout(snap, 120);
        }}
        onKeyDown={(e) => {
          if (!showList) {
            if (e.key === "Enter") snap();
            return;
          }
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, matches.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            pick(matches[active] ?? canonicalizeCity(city));
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {showList ? (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl bg-white shadow-lg ring-1 ring-emerald-900/10">
          {matches.map((c, i) => (
            <li key={c}>
              <button
                type="button"
                className={`w-full px-3 py-2.5 text-left text-sm ${
                  i === active ? "bg-emerald-50 font-medium text-teal-900" : ""
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(c)}
              >
                {c}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
