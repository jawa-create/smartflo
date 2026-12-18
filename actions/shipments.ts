"use server";
export type ShipmentInput = { type: "cod" | "non_cod"; courier: string; cnNumber?: string; codAmount?: number; shippingCost?: number; notes?: string };
const archived = () => ({ error: "This invoice-linked COD record is archived. Manage current collections in COD Payment from tracked parcels." });
export async function createShipmentForInvoice(_invoiceId: string, _input: ShipmentInput) { void _invoiceId; void _input; return archived(); }
export async function updateCodPayment(_shipmentId: string, _paymentStatus: string) { void _shipmentId; void _paymentStatus; return archived(); }
export async function updateShipmentStatus(_shipmentId: string, _input: { deliveryStatus?: string; paymentStatus?: string; cnNumber?: string; notes?: string }) { void _shipmentId; void _input; return archived(); }
export async function updateShipmentDetails(_shipmentId: string, _input: { courier?: string; cnNumber?: string; shippingCost?: number; codAmount?: number; notes?: string }) { void _shipmentId; void _input; return archived(); }
