import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { startOfDay } from "@/lib/dates";

function contains(q: string) {
  return { contains: q, mode: "insensitive" as const };
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "auth" }, { status: 401 });

  const type = req.nextUrl.searchParams.get("type");
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();

  if (type === "customers") {
    if (!q) return NextResponse.json([]);
    const customers = await prisma.customer.findMany({
      where: {
        active: true,
        walkIn: false,
        OR: [{ name: contains(q) }, { address: contains(q) }, { phone: contains(q) }],
      },
      include: {
        invoices: { orderBy: { date: "desc" }, take: 1, select: { date: true, number: true } },
      },
      orderBy: [{ walkIn: "desc" }, { name: "asc" }],
      take: q ? 8 : 3,
    });
    return NextResponse.json(
      customers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        address: c.address,
        balance: c.balance,
        walkIn: c.walkIn,
        code: c.id.slice(-4).toUpperCase(),
        lastInvoiceDate: c.invoices[0]?.date ?? null,
        lastInvoiceNumber: c.invoices[0]?.number ?? null,
      })),
    );
  }

  if (type === "products") {
    if (!q) return NextResponse.json([]);
    const today = startOfDay();
    const products = await prisma.product.findMany({
      where: { active: true, name: contains(q) },
      include: { batches: true },
      orderBy: { name: "asc" },
      take: 10,
    });
    return NextResponse.json(
      products.map((p) => {
        const live = p.batches.filter((b) => b.qtyOnHand > 0 && b.expiryDate >= today);
        const qty = live.reduce((s, b) => s + b.qtyOnHand, 0);
        const nearest = live.sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime())[0];
        return {
          id: p.id,
          name: p.name,
          unit: p.unit,
          salePrice: p.salePrice,
          defaultCost: p.defaultCost,
          qty,
          nearestExpiry: nearest?.expiryDate ?? null,
        };
      }),
    );
  }

  if (type === "suppliers") {
    const suppliers = await prisma.supplier.findMany({
      where: q ? { active: true, name: contains(q) } : { active: true },
      orderBy: { name: "asc" },
      take: 12,
    });
    return NextResponse.json(suppliers);
  }

  if (type === "invoices") {
    const invoices = await prisma.invoice.findMany({
      where: {
        NOT: {
          shipments: { some: {} },
        },
        status: { not: "returned" },
        ...(q
          ? {
              OR: [
                { customer: { name: contains(q) } },
                ...(Number.isFinite(Number(q)) && q !== "" ? [{ number: Number(q) }] : []),
              ],
            }
          : {}),
      },
      include: { customer: true },
      orderBy: { date: "desc" },
      take: 12,
    });
    return NextResponse.json(
      invoices.map((inv) => ({
        id: inv.id,
        number: inv.number,
        total: inv.total,
        date: inv.date,
        customerName: inv.customer.name,
      })),
    );
  }

  return NextResponse.json([]);
}
