import { prisma } from "@/lib/prisma";

/** Public health check — ping every few days to keep hosted DB awake (e.g. cron-job.org). */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({
      ok: true,
      service: "smartflo",
      db: "ok",
      ts: new Date().toISOString(),
    });
  } catch {
    console.error("SmartFlo database health check failed");
    return Response.json(
      {
        ok: false,
        service: "smartflo",
        db: "error",
        ts: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
