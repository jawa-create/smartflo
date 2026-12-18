import { money } from "@/lib/money";

type Bar = { label: string; value: number; color?: string };

export function BarChart({ title, bars }: { title: string; bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-emerald-900/5">
      <h2 className="mb-3 font-semibold text-emerald-950">{title}</h2>
      {bars.length === 0 ? (
        <p className="text-sm text-emerald-900/60">No data in this range.</p>
      ) : (
        <div className="space-y-2">
          {bars.map((b) => (
            <div key={b.label}>
              <div className="mb-0.5 flex justify-between text-xs text-emerald-900/70">
                <span>{b.label}</span>
                <span>{money(b.value)}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-emerald-50">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(2, (b.value / max) * 100)}%`,
                    background: b.color ?? "#1f4d66",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SplitChart({
  title,
  left,
  right,
}: {
  title: string;
  left: { label: string; value: number };
  right: { label: string; value: number };
}) {
  const total = Math.max(1, left.value + right.value);
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-emerald-900/5">
      <h2 className="mb-3 font-semibold text-emerald-950">{title}</h2>
      <div className="flex h-4 overflow-hidden rounded-full">
        <div className="bg-teal-700" style={{ width: `${(left.value / total) * 100}%` }} />
        <div className="bg-amber-500" style={{ width: `${(right.value / total) * 100}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs">
        <span className="text-teal-800">
          {left.label} {money(left.value)}
        </span>
        <span className="text-amber-800">
          {right.label} {money(right.value)}
        </span>
      </div>
    </div>
  );
}
