"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { parseInputDate } from "@/lib/dates";
import { safeAmount } from "@/lib/money";
import { userFacingError } from "@/lib/errors";
import { parcelLabel, setParcelCollection } from "@/lib/cod-collections";
import { COURIERS } from "@/lib/shipments";
import { LOG_CARD_STATUSES } from "@/lib/courier-track";
import { monthKey } from "@/lib/report-periods";
import { lockShipmentMonths, syncShipmentMonth } from "@/lib/shipment-expenses";

export type ShipmentLogInput = {
  date: string;
  recipientName: string;
  destination?: string;
  courier: string;
  trackingNumber: string;
  webtrackCode?: string;
  type: "cod" | "non_cod";
  codAmount?: number;
  shippingCost?: number;
  deliveryStatus?: string;
};

function validate(input: ShipmentLogInput, carryover = false) {
  if (!input.recipientName?.trim()) return "Recipient name is required";
  if (!parseInputDate(input.date)) return "Pick a valid date";
  if (!COURIERS.includes(input.courier as (typeof COURIERS)[number])) {
    return "Pick a courier (TCS, Trax, Daewoo, Leopard, Pakistan Post)";
  }
  if (!carryover && !input.trackingNumber?.trim()) return "Tracking / CN number is required";
  if (input.type !== "cod" && input.type !== "non_cod") return "Invalid parcel type";
  const statusIds = LOG_CARD_STATUSES.map((s) => s.id);
  if (!(carryover && input.deliveryStatus === "unknown") && input.deliveryStatus && !statusIds.includes(input.deliveryStatus as (typeof statusIds)[number])) {
    return "Invalid delivery status";
  }
  if (!carryover && input.courier === "Daewoo") {
    const wt = String(input.webtrackCode ?? "").replace(/\D/g, "");
    if (wt.length !== 4) return "Daewoo needs the 4-digit webtrack code";
  }
  return null;
}

function webtrackFor(courier: string, raw?: string) {
  if (courier !== "Daewoo") return "";
  return String(raw ?? "").replace(/\D/g, "").slice(0, 4);
}

async function findDuplicate(
  trackingNumber: string,
  courier: string,
  webtrackCode: string,
  excludeId?: string,
) {
  const cn = trackingNumber.trim();
  if (!cn) return null;
  const rows = await prisma.shipmentLog.findMany({
    where: {
      deletedAt: null,
      trackingNumber: { equals: cn, mode: "insensitive" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: {
      id: true,
      number: true,
      recipientName: true,
      courier: true,
      webtrackCode: true,
      date: true,
    },
    take: 8,
  });
  if (!rows.length) return null;
  // Same CN + same courier (and same webtrack for Daewoo) counts as duplicate
  const hit =
    rows.find((r) => {
      if (r.courier !== courier) return false;
      if (courier === "Daewoo") return r.webtrackCode === webtrackCode || !webtrackCode;
      return true;
    }) ?? rows[0];
  return hit;
}

export async function createShipmentLog(input: ShipmentLogInput) {
  try {
    const user = await requireUser();
    const err = validate(input);
    if (err) return { error: err };

    const wt = webtrackFor(input.courier, input.webtrackCode);
    const dup = await findDuplicate(input.trackingNumber, input.courier, wt);
    if (dup) {
      return {
        error: `Already logged as ${parcelLabel(dup.number)} · ${dup.recipientName} (${dup.courier}). Open that parcel or use a different CN.`,
        duplicateId: dup.id,
      };
    }

    const date = parseInputDate(input.date)!;
    const created = await prisma.$transaction(async tx => {
      const key = monthKey(date);
      await lockShipmentMonths(tx, [key]);
      const parcel = await tx.shipmentLog.create({
      data: {
        date,
        recipientName: input.recipientName.trim(),
        destination: input.destination?.trim() ?? "",
        courier: input.courier,
        trackingNumber: input.trackingNumber.trim(),
        webtrackCode: wt,
        type: input.type,
        codAmount: input.type === "cod" ? safeAmount(input.codAmount) : 0,
        shippingCost: Math.round(safeAmount(input.shippingCost)),
        deliveryStatus: input.deliveryStatus ?? "in_transit",
        paymentStatus: input.type === "cod" ? "pending" : "n_a",
        notes: "",
      },
      });
      await syncShipmentMonth(tx, key, user.sub);
      return parcel;
    });

    revalidatePath("/shipments");
    revalidatePath("/reports");
    revalidatePath("/");
    revalidatePath("/shipment-log");
    revalidatePath("/expenses");
    return { id: created.id };
  } catch (e) {
    return { error: userFacingError(e, "Could not save parcel") };
  }
}

export async function updateShipmentLog(id: string, input: ShipmentLogInput) {
  try {
    const user = await requireUser();
    const existing = await prisma.shipmentLog.findUniqueOrThrow({ where: { id } });
    const err = validate(input, !!existing.migrationKey);
    if (err) return { error: err };

    const wt = webtrackFor(input.courier, input.webtrackCode);
    const dup = await findDuplicate(input.trackingNumber, input.courier, wt, id);
    if (dup) {
      return {
        error: `CN already used on ${parcelLabel(dup.number)} · ${dup.recipientName}.`,
        duplicateId: dup.id,
      };
    }

    const date = parseInputDate(input.date)!;
    await prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`parcel:${id}`}))`;
      const old = await tx.shipmentLog.findUniqueOrThrow({ where: { id } });
      if (old.paymentStatus === "received" && (input.type !== "cod" || safeAmount(input.codAmount) !== old.codAmount)) throw new Error("Correct the collection back to Pending before changing its type or COD amount");
      if (old.deletedAt) throw new Error("This parcel has been deleted");
      const keys = [monthKey(old.date), monthKey(date)];
      await lockShipmentMonths(tx, keys);
      await tx.shipmentLog.update({
      where: { id },
      data: {
        date,
        recipientName: input.recipientName.trim(),
        destination: input.destination?.trim() ?? "",
        courier: input.courier,
        trackingNumber: input.trackingNumber.trim(),
        webtrackCode: wt,
        type: input.type,
        codAmount: input.type === "cod" ? safeAmount(input.codAmount) : 0,
        shippingCost: Math.round(safeAmount(input.shippingCost)),
        deliveryStatus: input.deliveryStatus ?? "in_transit",
        paymentStatus: input.type === "cod" ? (old.type === "cod" ? old.paymentStatus : "pending") : "n_a",
        receivedAt: input.type === "cod" ? old.receivedAt : null,

      },
      });
      for (const key of new Set(keys)) await syncShipmentMonth(tx, key, user.sub);
    });

    revalidatePath("/shipments");
    revalidatePath("/reports");
    revalidatePath("/");
    revalidatePath("/shipment-log");
    revalidatePath(`/shipment-log/${id}`);
    revalidatePath("/expenses");
    return { ok: true as const };
  } catch (e) {
    return { error: userFacingError(e, "Could not update parcel") };
  }
}

export async function findShipmentLogByCn(trackingNumber: string) {
  try {
    await requireUser();
    const cn = trackingNumber.trim();
    if (!cn) return { match: null };
    const match = await prisma.shipmentLog.findFirst({
      where: { deletedAt: null, trackingNumber: { equals: cn, mode: "insensitive" } },
      select: { id: true, number: true, recipientName: true, courier: true },
      orderBy: { date: "asc" },
    });
    return { match };
  } catch {
    return { match: null };
  }
}

export async function updateShipmentLogStatus(
  id: string,
  input: { deliveryStatus: string },
) {
  try {
    await requireUser();
    const statusIds = LOG_CARD_STATUSES.map((s) => s.id);
    if (!statusIds.includes(input.deliveryStatus as (typeof statusIds)[number])) return { error: "Invalid delivery status" };
    await prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`parcel:${id}`}))`;
      const parcel = await tx.shipmentLog.findUniqueOrThrow({ where: { id } });
      if (parcel.deletedAt) throw new Error("This parcel has been deleted");
      await tx.shipmentLog.update({ where: { id }, data: { deliveryStatus: input.deliveryStatus } });
    });

    revalidatePath("/shipments");
    revalidatePath("/reports");
    revalidatePath("/");
    revalidatePath("/shipment-log");
    revalidatePath(`/shipment-log/${id}`);
    return { ok: true as const };
  } catch (e) {
    return { error: userFacingError(e, "Could not update status") };
  }
}

export async function deleteShipmentLog(id: string) {
  try {
    const user = await requireUser();
    await prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`parcel:${id}`}))`;
      const old = await tx.shipmentLog.findUniqueOrThrow({ where: { id } });
      if (old.paymentStatus === "received") throw new Error("Correct the collection back to Pending before deleting this parcel");
      const key = monthKey(old.date);
      await lockShipmentMonths(tx, [key]);
      await tx.shipmentLog.update({ where: { id }, data: { deletedAt: new Date() } });
      await syncShipmentMonth(tx, key, user.sub);
    });
    revalidatePath("/shipments");
    revalidatePath("/reports");
    revalidatePath("/");
    revalidatePath("/shipment-log");
    revalidatePath("/expenses");
    return { ok: true as const };
  } catch (e) {
    return { error: userFacingError(e, "Could not delete parcel") };
  }
}

export async function updateParcelCollection(id: string, status: "pending" | "received") {
  try {
    const user = await requireUser();
    if (status !== "pending" && status !== "received") return { error: "Choose Pending or Received" };
    await prisma.$transaction(tx => setParcelCollection(tx, id, status, user.sub));
    for (const path of ["/shipments", "/shipment-log", `/shipment-log/${id}`, "/", "/reports"]) revalidatePath(path);
    return { ok: true as const };
  } catch (error) { return { error: userFacingError(error, "Could not update collection") }; }
}
