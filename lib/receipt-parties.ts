const phoneKey = (v:string)=>v.replace(/\D/g, "");
type Party = { name: string; phone: string; address: string; city: string; section: string };
const clean = (v: unknown, limit = 400) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
const party = (v: unknown): Party => {
  const p = v && typeof v === "object" ? v as Record<string, unknown> : {};
  return { name: clean(p.name, 160), phone: clean(p.phone, 30), address: clean(p.address), city: clean(p.city, 80), section: clean(p.section, 80) };
};
const key = (v: string) => v.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// New scans separate the two printed parties. Old saved flat parses remain compatible.
export function receiptContacts(raw: Record<string, unknown>, warnings: string[]) {
  if (raw.receiver === undefined) return { recipientName: clean(raw.recipientName, 160), phone: clean(raw.phone, 30), address: clean(raw.address), destination: clean(raw.destination, 80) };
  const receiver = party(raw.receiver), sender = party(raw.sender);
  const section = key(receiver.section);
  const receiverSection = /^(receiver|consignee|recipient|receiverdetails|receiverdetail|consigneedetails|recipientdetails|receivername|consigneename|recipientname|receiverconsignee|consigneereceiver|to)$/.test(section);
  const samePhone = phoneKey(receiver.phone).length >= 7 && phoneKey(receiver.phone) === phoneKey(sender.phone);
  const sameAddress = key(receiver.address).length >= 8 && key(receiver.address) === key(sender.address);
  const sameName = !!key(receiver.name) && key(receiver.name) === key(sender.name);
  const destinationSection = /^(destination|destinationterminal|destinationterminalccp|destinationdetails)$/.test(section)
    && /daewoo|fastex/i.test(String(raw.courier??"")) && !sender.section && !sender.name && !sender.city && !sender.phone && !sender.address;
  if (!(receiverSection || destinationSection) || (sameName && (samePhone || sameAddress))) {
    warnings.push("Receiver details could not be separated from the sender — check the Receiver/Consignee section and enter them.");
    return { recipientName: "", phone: "", address: "", destination: "" };
  }
  if (samePhone) {
    receiver.phone = "";
  }
  if (sameAddress) {
    receiver.address = "";
  }
  return { recipientName: receiver.name, phone: receiver.phone, address: receiver.address, destination: receiver.city };
}

const partySchema = (description: string) => ({
  type: "object", description,
  properties: {
    section: { type: "string", description: "Exact printed heading of this party block, such as RECEIVER, Consignee Details or To; blank if not readable. For a receiver-only Daewoo crop, a visible Destination Terminal / CCP anchor is also accepted; never invent a heading." },
    name: { type: "string" }, city: { type: "string", description: "City of this party, not the courier origin." },
  }, required: ["section", "name", "city"], additionalProperties: false,
});
export const RECEIPT_SCHEMA = {
  type: "object",
  properties: {
    receiver: partySchema("Delivery recipient only. Never fill from Sender, Shipper or Origin."),
    sender: partySchema("Sender/shipper block only if visible. If cropped out, all fields are empty strings; do not reconstruct the sender or duplicate the receiver."),
    date: { type: ["string", "null"], description: "Booking date as DDMMYYYY." },
    courier: { type: "string", enum: ["TCS", "Trax", "Daewoo", "Leopard", "Pakistan Post", ""] },
    trackingNumber: { type: "array", items: { type: "string", minLength: 1, maxLength: 1 } }, webtrackCode: { type: "string" },
    type: { type: "string", enum: ["cod", "non_cod"] },
    codAmount: { type: "number" }, shippingCost: { type: "number" },
    codAmountLabel: { type: "string" }, shippingCostLabel: { type: "string" },
  },
  required: ["receiver", "sender", "date", "courier", "trackingNumber", "webtrackCode", "type", "codAmount", "shippingCost", "codAmountLabel", "shippingCostLabel"],
  additionalProperties: false,
};

export const CROPPED_RECEIPT_RULES = `CROPPED / RECEIVER-ONLY RECEIPTS:
- The image may be only part of a receipt. A visible receiver block is valid even when the entire sender block is outside the image. Do not require both blocks, reconstruct the missing sender, or copy the receiver into sender. If sender is cropped out, return sender as {"section":"","name":"","city":""}.
- Identify parties using visible printed Receiver/Consignee/To labels, not absolute position, the first name, or a presumed full-page layout. On a cropped Daewoo photo the Receiver may be at the top or left of the image. The Booking Slip layout normally has Sender above Receiver only when the full slip is visible.
- Daewoo: read the recipient person underneath the receiver branch line. Use the destination terminal/city, never the source terminal. If the Receiver heading alone is cropped out but a Destination Terminal / CCP heading visibly anchors the sole recipient block and no sender block is visible, copy that exact destination heading into receiver.section. Do not use an Origin/Source/Sender heading as evidence.
- Keep every independently readable field even if a different field is cropped out. Missing date = null; missing codes/city/name = ""; missing amounts = 0 with an empty amount label. Never invent numbers, infer COD from WT, reuse data from another receipt, or supply sender information because the receiver is missing.
- Missing courier branding is not proof of another courier. W.T Code / WTC COD together with Daewoo-specific charge/terminal labels can identify Daewoo. A phone number, a generic name, or digits alone cannot identify a courier.
`;
