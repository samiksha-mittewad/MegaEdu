import { PrismaClient } from "@prisma/client";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { mountAnalytics } from "../src/modules/analytics/routes.js";
import { filters, reportingPeriods } from "../src/modules/analytics/period.js";
import { balance, settlement } from "../src/modules/commercial/ledger.js";

describe("analytics periods and arithmetic", () => {
  it("uses the inclusive IST calendar date as a half-open UTC interval", () => {
    const { current, previous } = reportingPeriods("2024-02-29", "2024-02-29");
    expect(current.gte.toISOString()).toBe("2024-02-28T18:30:00.000Z");
    expect(current.lt.toISOString()).toBe("2024-02-29T18:30:00.000Z");
    expect(previous.lt).toEqual(current.gte);
    expect(previous.lt.getTime() - previous.gte.getTime()).toBe(86_400_000);
  });

  it("rejects invalid dates, extra fields, repeated inputs and unbounded ranges", () => {
    expect(filters.safeParse({ from: "2023-02-29", to: "2023-03-01" }).success).toBe(false);
    expect(filters.safeParse({ from: "2024-02-29", to: "2024-02-28" }).success).toBe(false);
    expect(filters.safeParse({ from: "2024-01-01", to: "2025-01-01" }).success).toBe(false);
    expect(filters.safeParse({ from: "2024-01-01", to: "2024-01-01", sql: "SELECT 1" }).success).toBe(false);
    expect(filters.safeParse({ from: "2024-01-01", to: "2024-01-01", cycle: ["2024", "2025"] }).success).toBe(false);
  });

  it("preserves signed paise balances including overpayments and refunds", () => {
    expect(settlement(10_000, 2_000, 500, 9_000, 100)).toEqual({ due: 7_500, net: 8_900, outstanding: -1_400 });
  });
});

describe.runIf(process.env.RUN_STUDENT_DB_TESTS === "1")("analytics against PostgreSQL", () => {
  const db = new PrismaClient();
  const actor = { id: "phase10-qa-admin", name: "QA", email: "phase10-qa@example.test", role: "ADMIN" as const, emailVerified: true as const, twoFactorEnabled: true };
  const authorize: PortalAuthorization = async (req, res) => {
    const role = req.get("X-Actor");
    if (!role) { res.sendStatus(401); return; }
    if (role === "ADMIN") return actor;
    if (role === "SUPER_ADMIN") return { ...actor, role };
    res.sendStatus(403);
  };
  const app = express();
  mountAnalytics(app, db, authorize);
  const api = request(app);
  const url = "/api/v1/admin/analytics";
  const dates = { from: "2024-02-29", to: "2024-02-29" };
  const leadIds = ["phase10-qa-prior", "phase10-qa-current", "phase10-qa-excluded"];
  beforeAll(async () => {
    await db.user.create({ data: actor });
    await db.lead.createMany({ data: [
      { id: leadIds[0], name: "QA example", phone: "0000000000", createdAt: new Date("2024-02-28T18:29:59.999Z") },
      { id: leadIds[1], name: "QA example", phone: "0000000000", createdAt: new Date("2024-02-28T18:30:00.000Z") },
      { id: leadIds[2], name: "QA example", phone: "0000000000", createdAt: new Date("2024-02-29T18:30:00.000Z") },
    ] });
  });
  afterAll(async () => {
    await db.auditLog.deleteMany({ where: { actorId: actor.id } });
    await db.lead.deleteMany({ where: { id: { in: leadIds } } });
    await db.user.deleteMany({ where: { id: actor.id } });
    await db.$disconnect();
  });

  it("counts adjacent periods without double-counting boundary events or exposing names", async () => {
    const { body } = await api.get(url + "/report").query(dates).set("X-Actor", "ADMIN").expect(200);
    expect(body.data).toContainEqual(expect.objectContaining({ key: "leads", value: 1, prior: 1, change: 0 }));
    expect(JSON.stringify(body)).not.toContain("QA example");
  });

  it("rejects anonymous and out-of-role calls and limits finance independently", async () => {
    await api.get(url + "/report").query(dates).expect(401);
    await api.get(url + "/report").query(dates).set("X-Actor", "COUNSELLOR").expect(403);
    const { body } = await api.get(url + "/catalogue").set("X-Actor", "ADMIN").expect(200);
    expect(body.data).not.toContain("finance");
    await api.get(url + "/export").query({ ...dates, section: "finance" }).set("X-Actor", "ADMIN").expect(403);
    await api.get(url + "/report").query({ ...dates, section: "finance" }).set("X-Actor", "SUPER_ADMIN").expect(200);
  });

  it("reconciles collections and refunds to the Phase 8 ledger and excludes pending payments", async () => {
    const student = await db.studentProfile.create({ data: { userId: actor.id, firstName: "QA" } });
    const plan = await db.counsellingPlan.create({ data: { name: "QA", slug: "phase10-qa", stream: "QA", description: "QA", pricePaise: 10_000 } });
    const version = await db.packageVersion.create({ data: { planId: plan.id, version: 1, snapshot: {} } });
    const at = new Date("2024-02-29T10:00:00.000Z");
    const agreement = await db.studentPlan.create({ data: { studentId: student.id, planId: plan.id, packageVersionId: version.id, agreedFeePaise: 10_000, startsAt: at } });
    try {
      const payment = await db.payment.create({ data: { studentPlanId: agreement.id, amountPaise: 7_500, reference: "phase10-verified", method: "UPI", status: "CONFIRMED", verifiedAt: at, paidAt: at } });
      await db.payment.create({ data: { studentPlanId: agreement.id, amountPaise: 2_500, reference: "phase10-pending", method: "UPI", status: "PENDING", paidAt: at } });
      await db.planRefund.create({ data: { paymentId: payment.id, amountPaise: 1_000, actorId: actor.id, reference: "phase10-refund", requestKey: "phase10-refund", reason: "QA", createdAt: at } });
      const result = await api.get(url + "/report").query({ ...dates, section: "finance" }).set("X-Actor", "SUPER_ADMIN").expect(200);
      const ledger = await balance(db, agreement.id);
      for (const key of ["gross", "refunds", "net", "outstanding"] as const) {
        expect(result.body.data).toContainEqual(expect.objectContaining({ key, value: ledger[key] }));
      }
      expect(result.body.distribution.rows).toContainEqual({ label: "UPI", value: 7_500 });
      expect(JSON.stringify(result.body)).not.toContain("phase10-verified");
    } finally {
      await db.planRefund.deleteMany({ where: { payment: { studentPlanId: agreement.id } } });
      await db.payment.deleteMany({ where: { studentPlanId: agreement.id } });
      await db.studentPlan.delete({ where: { id: agreement.id } });
      await db.packageVersion.delete({ where: { id: version.id } });
      await db.counsellingPlan.delete({ where: { id: plan.id } });
      await db.studentProfile.delete({ where: { id: student.id } });
    }
  });

  it("exports aggregate CSV with date scope and a recorded audit event", async () => {
    const result = await api.get(url + "/export").query(dates).set("X-Actor", "ADMIN").expect(200);
    expect(result.headers["content-disposition"]).toContain("megas-executive-2024-02-29");
    expect(result.text).toContain("Asia/Kolkata");
    expect(result.text).not.toContain("QA example");
    expect(await db.auditLog.count({ where: { actorId: actor.id, action: "ANALYTICS_CSV_EXPORT", resourceId: "executive" } })).toBe(1);
  });
});
