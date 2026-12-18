import { prisma } from "@/lib/prisma";

export const DEFAULT_OWNER_SOURCES = ["Company"] as const;

export function labelOwnerSource(source: string) {
  return source;
}

export function normalizeOwnerSource(raw: string) {
  const s = raw.trim();
  if (!s) return "Company";
  if (s.toLowerCase() === "company" || s.toLowerCase() === "smartflo" || s.toLowerCase() === "smart flo") {
    return "Company";
  }
  return s;
}

export async function getAllOwnerSources(db: Pick<typeof prisma, "product"> = prisma) {
  const distinct = await db.product.findMany({
    select: { ownerSource: true },
    distinct: ["ownerSource"],
  });

  const ownersSet = new Set<string>(DEFAULT_OWNER_SOURCES);
  for (const p of distinct) {
    if (p.ownerSource && p.ownerSource.trim()) {
      ownersSet.add(normalizeOwnerSource(p.ownerSource));
    }
  }

  const list = Array.from(ownersSet);
  return list.sort((a, b) => {
    if (a === "Company") return -1;
    if (b === "Company") return 1;
    return a.localeCompare(b);
  });
}
