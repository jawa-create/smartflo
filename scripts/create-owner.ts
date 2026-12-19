import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

async function main() {
  const email = process.env.SMARTFLO_OWNER_EMAIL?.trim().toLowerCase();
  const name = process.env.SMARTFLO_OWNER_NAME?.trim();
  const password = process.env.SMARTFLO_OWNER_PASSWORD;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || name.length > 120) {
    throw new Error("Set a valid SMARTFLO_OWNER_EMAIL and SMARTFLO_OWNER_NAME.");
  }
  if (!password || password.length < 16 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Set SMARTFLO_OWNER_PASSWORD to at least 16 characters and no more than 72 bytes.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(721422680)::text`;
    if (await tx.user.count()) {
      throw new Error("An account already exists. This command only creates the first SmartFlo owner.");
    }
    await tx.user.create({ data: { email, name, passwordHash, role: "owner" } });
  });
  console.info("SmartFlo owner created.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not create the owner.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
