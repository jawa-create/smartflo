import { PrismaClient } from "@prisma/client";
import { runtimeDatabaseUrl } from "./database-url";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrisma() {
  const url = runtimeDatabaseUrl(process.env.SMARTFLO_DATABASE_URL, process.env.PRISMA_CONNECTION_LIMIT);
  return new PrismaClient({
    ...(url ? { datasources: { db: { url } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

/** Reuse one client per serverless instance — recreating on every request is very slow on Vercel. */
export const prisma = globalForPrisma.prisma ?? createPrisma();
globalForPrisma.prisma = prisma;
