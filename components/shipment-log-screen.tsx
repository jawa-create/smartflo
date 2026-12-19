"use client";
import { parcelLabel, collectionLabel } from "@/lib/cod-collections";

import Link from "next/link";
import { useMemo, useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownWideNarrow,
  ArrowUpRight,
  Check,
  ChevronDown,
  MapPin,
  Package,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Truck,
  X,
} from "lucide-react";
import { updateShipmentLogStatus } from "@/actions/shipment-log";
import { TrackShipmentButton } from "@/components/track-shipment-button";
import { shipmentLogFonts } from "@/lib/shipment-log-fonts";
import { COURIERS } from "@/lib/shipments";
import { money } from "@/lib/money";
import {
  LOG_CARD_STATUSES,
  LOG_STEPS,
  courierBrandColor,
  fmtShipLogDate,
  labelLogDeliveryStatus,
  logStatusStep,
  normalizeLogStatus,
  titleCaseName,
} from "@/lib/courier-track";
import "./shipment-log-screen.css";

const STATUS_OPTIONS = [
  { id: "open", label: "Open (not delivered)" },
  { id: "in_transit", label: "In transit" },
  { id: "out_for_delivery", label: "Out for delivery" },
  { id: "delivered", label: "Delivered" },
  { id: "return_to_origin", label: "Return to origin" },
  { id: "all", label: "All statuses" },
];

export type ShipLogParcel = {
  id: string;
  number: number | null;
  paymentStatus: string;
  date: string;
  recipientName: string;
  destination: string;
  courier: string;
  trackingNumber: string;
  webtrackCode: string;
  type: string;
  codAmount: number;
  deliveryStatus: string;
};

export function ShipmentLogScreen({
  parcels,
  from,
  to,
  status,
  kind,
  courier,
  initialQuery,
  initialSort,
}: {
  parcels: ShipLogParcel[];
  from: string;
  to: string;
  status: string;
  kind: string;
  courier: string;
  initialQuery: string;
  initialSort: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [sort, setSort] = useState(initialSort);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = [from || to, kind, courier, status !== "open" ? status : ""].filter(Boolean).length;

  const inRange = useMemo(
    () =>
      parcels.filter((p) => {
        if (from && p.date < from) return false;
        if (to && p.date > to) return false;
        if (kind && p.type !== kind) return false;
        if (courier && p.courier !== courier) return false;
        return true;
      }),
    [parcels, from, to, kind, courier],
  );

  const counts = useMemo(() => {
    const result: Record<string, number> = {
      unknown: 0,
      open: 0,
      all: inRange.length,
      in_transit: 0,
      out_for_delivery: 0,
      delivered: 0,
      return_to_origin: 0,
    };
    for (const p of inRange) {
      const n = normalizeLogStatus(p.deliveryStatus);
      result[n] += 1;
      if (n !== "unknown" && n !== "delivered" && n !== "return_to_origin") result.open += 1;
    }
    return result;
  }, [inRange]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return inRange
      .filter((p) => {
        const n = normalizeLogStatus(p.deliveryStatus);
        if (status === "open" && (n === "unknown" || n === "delivered" || n === "return_to_origin")) return false;
        if (status !== "open" && status !== "all" && n !== status) return false;
        return (
          !term ||
          [p.recipientName, p.trackingNumber, p.destination, p.courier, p.webtrackCode, parcelLabel(p.number)].some(
            (value) => value.toLowerCase().includes(term),
          )
        );
      })
      .sort((a, b) => {
        if (sort === "cod") {
          const difference = (b.type === "cod" ? b.codAmount : 0) - (a.type === "cod" ? a.codAmount : 0);
          if (difference) return difference;
        }
        const dateOrder = a.date.localeCompare(b.date) || (a.number ?? 0) - (b.number ?? 0);
        return sort === "newest" ? -dateOrder : dateOrder;
      });
  }, [inRange, q, status, sort]);

  const rangeLabel =
    from && to
      ? `${fmtShipLogDate(from)} – ${fmtShipLogDate(to)}`
      : from
        ? `From ${fmtShipLogDate(from)}`
        : to
          ? `Until ${fmtShipLogDate(to)}`
          : "All dates";
  const hasFilters = filterCount > 0 || Boolean(q.trim());

  function onStatus(p: ShipLogParcel, deliveryStatus: string) {
    setPendingId(p.id);
    setNotice(null);
    startTransition(async () => {
      try {
        const result = await updateShipmentLogStatus(p.id, { deliveryStatus });
        if (result.error) {
          setNotice({ error: true, text: result.error });
          return;
        }
        setNotice({
          error: false,
          text: `${titleCaseName(p.recipientName)} marked ${labelLogDeliveryStatus(deliveryStatus).toLowerCase()}.`,
        });
        router.refresh();
      } catch {
        setNotice({ error: true, text: "Status could not be saved. Check your connection and try again." });
      } finally {
        setPendingId(null);
      }
    });
  }

  return (
    <div className={`ship-log ${shipmentLogFonts}`}>
      <header className="sl-top">
        <div>
          <h1>Shipment log</h1>
        </div>
        <Link href="/shipment-log/new" className="sl-add">
          <Plus size={18} aria-hidden="true" />
          <span>Add parcel</span>
        </Link>
      </header>

      <section className="sl-hero" aria-label={`Summary for ${rangeLabel}`}>
        <div className="sl-big">
          <span className="sl-hero-label">
            <Truck size={16} aria-hidden="true" /> On the way
          </span>
          <b>{counts.open}</b>
          <span>{counts.open === 1 ? "parcel" : "parcels"} awaiting delivery</span>
        </div>
        <div className="sl-side">
          <div>
            <span>Out for delivery</span>
            <b>{counts.out_for_delivery}</b>
          </div>
          <div>
            <span>In transit</span>
            <b>{counts.in_transit}</b>
          </div>
        </div>
        <p className="sl-hero-foot">
          {rangeLabel}
          {courier ? ` · ${courier}` : ""}
          {kind ? ` · ${kind === "cod" ? "COD" : "Non-COD"}` : ""}
          {status === "open"
            ? " · Open"
            : status === "all"
              ? " · All statuses"
              : ` · ${labelLogDeliveryStatus(status)}`}
        </p>
      </section>

      <div className="sl-toolbar">
        <div className="sl-search-row">
          <div className="sl-search-wrap">
            <Search size={19} aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, city or tracking number"
              aria-label="Search parcels by name, city, courier, parcel number or tracking number"
            />
            {q ? (
              <button type="button" className="sl-clear" onClick={() => setQ("")} aria-label="Clear search">
                <X size={17} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className={`sl-filter-toggle ${filtersOpen || filterCount ? "is-active" : ""}`}
            onClick={() => setFiltersOpen((v) => !v)}
            aria-label="Open filters"
            aria-expanded={filtersOpen}
            aria-controls="sl-filter-panel"
          >
            <SlidersHorizontal size={20} aria-hidden="true" />
            {filterCount > 0 ? <b>{filterCount}</b> : null}
          </button>
        </div>

        {filtersOpen ? (
          <form id="sl-filter-panel" className="sl-filters" method="get" action="/shipment-log">
            <input type="hidden" name="q" value={q} />
            <input type="hidden" name="sort" value={sort} />
            <label>
              From date
              <input type="date" name="from" defaultValue={from} />
            </label>
            <label>
              To date
              <input type="date" name="to" defaultValue={to} />
            </label>
            <label>
              Status
              <select name="status" defaultValue={status || "open"}>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Courier
              <select name="courier" defaultValue={courier}>
                <option value="">All couriers</option>
                {COURIERS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Parcel type
              <select name="kind" defaultValue={kind}>
                <option value="">COD & Non-COD</option>
                <option value="cod">COD only</option>
                <option value="non_cod">Non-COD only</option>
              </select>
            </label>
            <div className="sl-filter-footer">
              <Link href="/shipment-log" className="sl-reset">
                Reset filters
              </Link>
              <button type="submit" className="sl-add">
                Apply filters
              </button>
            </div>
          </form>
        ) : null}
      </div>

      {notice ? (
        <div className={`sl-notice ${notice.error ? "is-error" : ""}`} role={notice.error ? "alert" : "status"}>
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="sl-list-heading">
        <p role="status">
          <b>{list.length}</b> {list.length === 1 ? "parcel" : "parcels"}
          {q.trim() ? " found" : ""}
        </p>
        <label className="sl-sort">
          <ArrowDownWideNarrow size={16} aria-hidden="true" />
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort parcels">
            <option value="oldest">Oldest first</option>
            <option value="newest">Newest first</option>
            <option value="cod">Highest COD</option>
          </select>
        </label>
      </div>

      {list.length === 0 ? (
        <div className="sl-empty">
          <Package size={36} strokeWidth={1.4} aria-hidden="true" />
          <h2>{hasFilters ? "No matching parcels" : "All caught up"}</h2>
          <div>
            {q.trim() ? (
              <button type="button" className="sl-reset" onClick={() => setQ("")}>
                Clear search
              </button>
            ) : null}
            {hasFilters ? (
              <Link href="/shipment-log?status=all" className="sl-add">
                View all parcels
              </Link>
            ) : (
              <Link href="/shipment-log/new" className="sl-add">
                <Plus size={16} aria-hidden="true" />
                Add parcel
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="sl-list">
          {list.map((p) => {
            const n = normalizeLogStatus(p.deliveryStatus);
            const step = logStatusStep(n);
            const saving = pendingId === p.id && isPending;
            return (
              <article key={p.id} className="sl-card" data-status={n} aria-busy={saving}
                style={{ "--courier-color": courierBrandColor(p.courier) } as CSSProperties}>
                <div className="sl-card-top">
                  <span className="sl-courier" data-courier={p.courier}>
                    {p.courier === "Leopard" ? "Leopards" : p.courier}
                    <span>{parcelLabel(p.number)}</span>
                    {p.courier === "Daewoo" && p.webtrackCode ? (
                      <span className="sl-wt" title="Webtrack code">
                        WT {p.webtrackCode}
                      </span>
                    ) : null}
                  </span>
                  <span className="sl-pill">
                    {labelLogDeliveryStatus(n)}
                  </span>
                </div>

                <Link className="sl-recipient" href={`/shipment-log/${p.id}`} prefetch={false}>
                  <h2>{titleCaseName(p.recipientName)}</h2>
                  <ArrowUpRight size={18} aria-hidden="true" />
                  <span className="sr-only">Open parcel details</span>
                </Link>

                <div className="sl-meta">
                  <span>
                    <MapPin size={14} aria-hidden="true" />
                    {p.destination || "No destination"}
                  </span>
                  <time dateTime={p.date}>{fmtShipLogDate(p.date)}</time>
                </div>

                <div className="sl-parcel-info">
                  <span className={`sl-kind ${p.type === "cod" ? "is-cod" : ""}`}>
                    {p.type === "cod" ? "COD" : "Non-COD"}
                  </span>
                  {p.type === "cod" ? <b>{money(p.codAmount)}</b> : null}
                </div>

                {p.type === "cod" && p.paymentStatus === "received" ? <div className="sl-payment-state is-received"><p>{collectionLabel(p)}</p>{n === "return_to_origin" && p.paymentStatus === "received" ? <p className="sl-collection-warning">Received collection on returned parcel — review needed.</p> : null}</div> : null}
                {n === "unknown" ? <p className="my-3 text-sm">Tracking and delivery details unavailable.</p> : n === "return_to_origin" ? (
                  <p className="sl-returned-note">
                    <RotateCcw size={14} aria-hidden="true" />
                    Parcel returning to sender
                  </p>
                ) : (
                  <ol className="sl-progress" aria-label={`Delivery progress: ${labelLogDeliveryStatus(n)}`}>
                    {LOG_STEPS.map((s, j) => (
                      <li key={s.id} className={j < step ? "is-complete" : j === step ? "is-current" : ""} aria-current={j === step ? "step" : undefined}>
                        <span className="sl-step-dot" aria-hidden="true">
                          {j < step || n === "delivered" ? <Check size={16} /> : j === 0 ? <Truck size={16} /> : j === 1 ? <Package size={16} /> : <Check size={16} />}
                        </span>
                        <small>{s.label}</small>
                      </li>
                    ))}
                  </ol>
                )}

                <div className="sl-act">
                  <label>
                    <span>{saving ? "Saving status…" : "Update status"}</span>
                    <select
                      aria-label={`Status for ${titleCaseName(p.recipientName)}`}
                      value={n}
                      disabled={isPending}
                      onChange={(e) => onStatus(p, e.target.value)}
                    >
                      {n === "unknown" ? <option value="unknown">Details unavailable</option> : null}
                      {LOG_CARD_STATUSES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} aria-hidden="true" />
                  </label>
                  <TrackShipmentButton
                    courier={p.courier}
                    trackingNumber={p.trackingNumber}
                    className="sl-track"
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
