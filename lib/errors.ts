import { Prisma } from "@prisma/client";

/** Server actions can break `instanceof` — match by name/message too. */
export function userFacingError(e: unknown, fallback: string): string {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") {
      const target = String(e.meta?.target ?? "");
      if (target.includes("number")) {
        return "This invoice number is already used. Pick a different number.";
      }
      return "That value is already used.";
    }
    if (e.code === "P2003") {
      return "A linked record is missing. Sign out and sign in again.";
    }
  }

  if (e instanceof Prisma.PrismaClientValidationError) {
    if (String(e.message).includes("deliveryCharge")) {
      return "Database was updated — stop the app and run: npm run dev";
    }
    const first = String(e.message).split("\n").find((l) => l.trim()) ?? "";
    if (first.includes("Unknown argument")) {
      return "App needs a restart — stop and run npm run dev again.";
    }
  }

  if (e instanceof Error) {
    if (e.name === "StockError") return e.message;
    if (e.message.includes("Not enough stock")) return e.message;
    if (e.message.includes("already used")) return e.message;
    if (e.message.includes("Unknown argument") || e.message.includes("Unknown field")) {
      return "App needs a restart — stop and run npm run dev again.";
    }
    if (/transaction|timed out|P2028|P2024|max clients|EMAXCONN/i.test(e.message)) {
      return "Database was busy. Wait a few seconds and save again.";
    }
    if (e.message.length > 8 && e.message.length < 180 && !e.message.includes("prisma")) {
      return e.message;
    }
  }

  return fallback;
}

export function isDuplicateInvoiceNumberError(message: string) {
  return /invoice number.*already used/i.test(message);
}
