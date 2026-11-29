import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
const db = new PrismaClient();
try {
  const email = z.email().parse(process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase());
  const password = z.string().min(16).max(128).parse(process.env.BOOTSTRAP_ADMIN_PASSWORD);
  const hash = await hashPassword(password);
  await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(417631)`;
    if (await tx.user.count({ where: { role: "SUPER_ADMIN" } })) throw new Error("A super administrator already exists.");
    const id = randomUUID();
    await tx.user.create({ data: { id, name: "Super administrator", email, role: "SUPER_ADMIN", emailVerified: true, twoFactorEnabled: true,
      accounts: { create: { id: randomUUID(), providerId: "credential", accountId: id, password: hash } } } });
    await tx.auditLog.create({ data: { actorId: id, resourceId: id, resourceType: "User", action: "SUPER_ADMIN_BOOTSTRAPPED" } });
  });
  console.log("Super administrator created.");
} catch {
  console.error("Bootstrap failed. Check inputs, database availability and whether a super administrator already exists.");
  process.exitCode = 1;
} finally { await db.$disconnect(); }
