"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type CSSProperties, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { Check, CheckCheck, Search, SlidersHorizontal, Truck, X } from "lucide-react";
import { money, sumAmounts } from "@/lib/money";
import { COURIERS } from "@/lib/shipments";
import { courierBrandColor, labelLogDeliveryStatus } from "@/lib/courier-track";
import { afterCodGovernmentCut, parcelLabel, type CollectionView } from "@/lib/cod-collections";
import { updateParcelCollection } from "@/actions/shipment-log";
import { ParcelCollectionButton } from "@/components/parcel-collection-button";
import "./cod-payments-screen.css";
import "./cod-card-layout.css";

export type CodParcel = {
  id: string; number: number | null; recipientName: string; destination: string;
  courier: string; trackingNumber: string; codAmount: number;
  deliveryStatus: string; paymentStatus: string; date: string; receivedAt: string | null;
};
const COURIER_BALANCE_ORDER = ["TCS", "Daewoo", "Trax", "Leopard", "Pakistan Post"] as const;
const SMARTFLO_CARD_COURIER_COLORS: Record<string, string> = { TCS: "#d72a43", Daewoo: "#2267d9", Trax: "#185744", Leopard: "#d6a315" };

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi", day: "2-digit", month: "short", year: "numeric",
});
function dateLabel(value: string) {
  return dateFormatter.format(new Date(value.length === 10 ? `${value}T12:00:00+05:00` : value));
}
function isPending(parcel: CodParcel) {
  return parcel.paymentStatus === "pending" && parcel.deliveryStatus !== "return_to_origin";
}

export function CodPaymentsScreen({ parcels, initialView }: { parcels: CodParcel[]; initialView: CollectionView }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [courier, setCourier] = useState("");
  const [delivery, setDelivery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterId = useId();
  const filterRef = useRef<HTMLDivElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [collectionError, setCollectionError] = useState<string | null>(null);
  const [collecting, startCollection] = useTransition();
  const filterCount = [courier, delivery, from || to].filter(Boolean).length;
  const pending = useMemo(() => parcels.filter(isPending), [parcels]);
  const delivered = pending.filter(parcel => parcel.deliveryStatus === "delivered");
  const other = pending.filter(parcel => parcel.deliveryStatus !== "delivered");
  const pendingTotal = sumAmounts(pending.map(parcel => parcel.codAmount));
  const rows = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const lower = from && to && from > to ? to : from;
    const upper = from && to && from > to ? from : to;
    return parcels.filter(parcel => {
      if (initialView === "pending" && !isPending(parcel)) return false;
      if (initialView === "paid" && parcel.paymentStatus !== "received") return false;
      if (courier && parcel.courier !== courier) return false;
      if (delivery === "delivered" && parcel.deliveryStatus !== "delivered") return false;
      if (delivery === "other" && parcel.deliveryStatus === "delivered") return false;
      if (lower && parcel.date < lower) return false;
      if (upper && parcel.date > upper) return false;
      return !term || [parcel.recipientName, parcel.destination, parcel.courier, parcel.trackingNumber, parcelLabel(parcel.number)]
        .some(value => value.toLocaleLowerCase().includes(term));
    });
  }, [parcels, initialView, courier, delivery, from, to, query]);

  useEffect(() => {
    if (!filtersOpen) return;
    function closeOutside(event: PointerEvent) {
      if (!filterRef.current?.contains(event.target as Node)) setFiltersOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { setFiltersOpen(false); filterButtonRef.current?.focus(); }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", escape);
    };
  }, [filtersOpen]);

  const selected = rows.filter(parcel => selection.includes(parcel.id) && isPending(parcel));
  const selectable = rows.filter(isPending);
  const allSelected = selectable.length > 0 && selected.length === selectable.length;
  function receiveSelected() {
    const ids = selected.map(parcel => parcel.id);
    startCollection(async () => {
      setCollectionError(null);
      const results = await Promise.all(ids.map(async id => {
        try { const result = await updateParcelCollection(id, "received"); return { id, error: result.error }; }
        catch { return { id, error: "Could not save. Check your connection and try again." }; }
      }));
      const successful = new Set(results.filter(result => !result.error).map(result => result.id));
      setSelection(previous => previous.filter(id => !successful.has(id)));
      setCollectionError(results.find(result => result.error)?.error ?? null);
      router.refresh();
    });
  }

  function clearFilters() { setCourier(""); setDelivery(""); setFrom(""); setTo(""); }
  const heading = initialView === "paid" ? "Received COD" : initialView === "all" ? "All COD" : "Pending COD";

  return <div className="smartflo-cod">
    <header className="page-heading"><h1>COD payments</h1></header>

    <div className="cod-summary-row cod-primary-summary">
      <Link href="/shipments" className="panel money-summary pending-summary">
        <span>Total pending COD</span><strong>{money(pendingTotal)}</strong>
        <small>{pending.length} {pending.length === 1 ? "parcel" : "parcels"}</small>
      </Link>
    </div>
    <div className="cod-summary-row cod-breakdown">
      <button type="button" className="panel money-summary" onClick={() => { setDelivery(delivery === "delivered" ? "" : "delivered"); if (initialView !== "pending") router.push("/shipments"); }} aria-pressed={delivery === "delivered"}>
        <span><CheckCheck size={16} aria-hidden="true" />Delivered unpaid</span><strong>{money(sumAmounts(delivered.map(parcel => parcel.codAmount)))}</strong>
      </button>
      <button type="button" className="panel money-summary" onClick={() => { setDelivery(delivery === "other" ? "" : "other"); if (initialView !== "pending") router.push("/shipments"); }} aria-pressed={delivery === "other"}>
        <span><Truck size={16} aria-hidden="true" />Not delivered</span><strong>{money(sumAmounts(other.map(parcel => parcel.codAmount)))}</strong>
      </button>
    </div>

    <section className="courier-balance-strip" aria-label="Courier balances">
      <h2>Courier balances</h2>
      <div className="courier-balances">
        {COURIER_BALANCE_ORDER.map(name => {
          const balance = pending.filter(parcel => parcel.courier === name);
          return <button type="button" key={name} className={`panel ${courier === name ? "selected" : ""}`} onClick={() => setCourier(courier === name ? "" : name)} aria-pressed={courier === name}>
            <span className="courier-name"><i style={{ background: courierBrandColor(name) }} />{name === "Leopard" ? "Leopards" : name}</span>
            <strong><span className="balance-currency">Rs</span><span>{money(sumAmounts(balance.map(parcel => parcel.codAmount))).replace(/^Rs\s*/, "")}</span></strong>
            <small>{money(sumAmounts(balance.filter(parcel => parcel.deliveryStatus === "delivered").map(parcel => parcel.codAmount)))} delivered unpaid</small>
          </button>;
        })}
      </div>
    </section>

    <nav className="segmented" aria-label="COD payment views">
      {([['pending', 'Pending'], ['paid', 'Paid'], ['all', 'All']] as const).map(([view, label]) => <Link key={view} href={view === "pending" ? "/shipments" : `/shipments?status=${view}`} className={initialView === view ? "active" : ""} aria-current={initialView === view ? "page" : undefined}>{label}</Link>)}
    </nav>

    <div className="cod-search-filters" ref={filterRef}>
      <label className="search-input"><Search size={20} aria-hidden="true" /><input aria-label="Search COD parcels" placeholder="Receiver, city or tracking code" value={query} onChange={event => setQuery(event.target.value)} />{query ? <button type="button" className="clear-search" aria-label="Clear search" onClick={() => setQuery("")}><X size={17} /></button> : null}</label>
      <button type="button" ref={filterButtonRef} className={`cod-filter-trigger ${filtersOpen || filterCount ? "active" : ""}`} aria-label={filterCount ? `Filters (${filterCount} active)` : "Filters"} aria-expanded={filtersOpen} aria-controls={filterId} onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={20} aria-hidden="true" />{filterCount ? <b>{filterCount}</b> : null}</button>
      {filtersOpen ? <section id={filterId} className="cod-filter-popover" aria-label="COD filters">
        <div className="cod-filter-heading"><h2>Filters</h2><button type="button" aria-label="Close filters" onClick={() => { setFiltersOpen(false); filterButtonRef.current?.focus(); }}><X size={19} /></button></div>
        <label className="filter-label">Courier<select value={courier} onChange={event => setCourier(event.target.value)}><option value="">All couriers</option>{COURIERS.map(name => <option key={name}>{name}</option>)}</select></label>
        <label className="filter-label">Delivery<select value={delivery} onChange={event => setDelivery(event.target.value)}><option value="">All delivery statuses</option><option value="delivered">Delivered</option><option value="other">Not delivered</option></select></label>
        <fieldset className="cod-date-range"><legend>Booking date</legend><label className="filter-label">From<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label><label className="filter-label">To<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label></fieldset>
        <div className="cod-filter-actions"><button type="button" className="text-button" onClick={clearFilters}>Clear filters</button><button type="button" className="button primary" onClick={() => { setFiltersOpen(false); filterButtonRef.current?.focus(); }}>Done</button></div>
      </section> : null}
    </div>
    {filterCount ? <div className="applied-filters">
      {courier ? <button type="button" className="filter-chip" onClick={() => setCourier("")}>{courier}<X size={14} aria-hidden="true" /><span className="sr-only">Remove courier filter</span></button> : null}
      {delivery ? <button type="button" className="filter-chip" onClick={() => setDelivery("")}>{delivery === "delivered" ? "Delivered" : "Not delivered"}<X size={14} aria-hidden="true" /><span className="sr-only">Remove delivery filter</span></button> : null}
      {from || to ? <button type="button" className="filter-chip" onClick={() => { setFrom(""); setTo(""); }}>{from || "Any date"} – {to || "Any date"}<X size={14} aria-hidden="true" /><span className="sr-only">Remove date filter</span></button> : null}
    </div> : null}

    <div className="cod-card-layout">
    {initialView === "pending" && selected.length ? <div className="selection-bar">
      <b>{selected.length} selected · {money(sumAmounts(selected.map(parcel => parcel.codAmount)))}</b>
      <button type="button" className="button primary" disabled={collecting} onClick={receiveSelected}><Check size={18} aria-hidden="true" />{collecting ? "Saving…" : "Mark received"}</button>
      <button type="button" className="text-button" disabled={collecting} onClick={() => setSelection([])}>Clear</button>
    </div> : null}
    <section className="panel data-panel" aria-label={heading}>
      <div className="panel-heading"><h2>{heading}</h2><span className="muted" role="status">{rows.length} {rows.length === 1 ? "parcel" : "parcels"}</span></div>
      {collectionError ? <p className="error" role="alert">{collectionError}</p> : null}
      {rows.length ? <div className="table-scroll"><table className="responsive-table cod-records">
        <thead><tr>{initialView === "pending" ? <th><input type="checkbox" aria-label="Select payable parcels on this page" checked={allSelected} disabled={collecting || !selectable.length} onChange={event => setSelection(event.target.checked ? selectable.map(parcel => parcel.id) : [])} /></th> : null}<th>Receiver</th><th>Courier</th><th>Delivery</th><th className="numeric">After 4% cut</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{rows.map(parcel => <tr key={parcel.id} style={{ "--courier": SMARTFLO_CARD_COURIER_COLORS[parcel.courier] ?? courierBrandColor(parcel.courier) } as CSSProperties}>
          {initialView === "pending" ? <td className="selection-cell"><input type="checkbox" aria-label={`Select ${parcelLabel(parcel.number)}`} disabled={collecting || !isPending(parcel)} checked={selection.includes(parcel.id)} onChange={event => setSelection(previous => event.target.checked ? [...previous, parcel.id] : previous.filter(id => id !== parcel.id))} /></td> : null}
          <td data-label="Receiver">
            <Link className="table-link" href={`/shipment-log/${parcel.id}`}>
              <span className="receiver-name">{parcel.recipientName}</span>
              <small>{parcel.destination || "City not recorded"} · {dateLabel(parcel.date)}</small>
            </Link>
          </td>
          <td data-label="Courier"><span className="courier-dot" style={{ background: SMARTFLO_CARD_COURIER_COLORS[parcel.courier] ?? courierBrandColor(parcel.courier) }} />{parcel.courier === "Leopard" ? "Leopards" : parcel.courier}</td>
          <td data-label="Delivery"><span className={`status-pill ${parcel.deliveryStatus}`}>{parcel.deliveryStatus === "unknown" ? "Details unavailable" : labelLogDeliveryStatus(parcel.deliveryStatus)}</span></td>
          <td data-label="After 4% cut" className="numeric amount-cell"><span className="cod-amount-primary">{money(afterCodGovernmentCut(parcel.codAmount))}</span><span className="cod-amount-secondary"><small>Original COD</small><strong>{money(parcel.codAmount)}</strong></span>{parcel.receivedAt ? <small className="amount-note">{dateLabel(parcel.receivedAt)}</small> : null}{parcel.deliveryStatus === "return_to_origin" ? <small className="amount-note">{parcel.paymentStatus === "received" ? "Received on returned parcel — review needed" : "No collection due"}</small> : null}</td>
          <td className="row-actions">{parcel.deliveryStatus === "return_to_origin" && parcel.paymentStatus !== "received" ? <Link className="text-button" href={`/shipment-log/${parcel.id}`}>View shipment</Link> : <ParcelCollectionButton id={parcel.id} paymentStatus={parcel.paymentStatus} returned={parcel.deliveryStatus === "return_to_origin"} appearance="cod" />}</td>
        </tr>)}</tbody>
      </table></div> : <div className="cod-empty"><h3>{query || filterCount ? "No matching parcels" : initialView === "paid" ? "No received COD" : "No pending COD"}</h3>{query || filterCount ? <button type="button" className="text-button" onClick={() => { setQuery(""); clearFilters(); }}>Clear search and filters</button> : null}</div>}
    </section></div>
  </div>;
}
