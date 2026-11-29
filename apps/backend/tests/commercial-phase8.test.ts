import { randomUUID } from "node:crypto";
import { PrismaClient, type Role } from "@prisma/client";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { mountCommercial } from "../src/modules/commercial/routes.js";
import { mountStudentPortal } from "../src/modules/student/routes.js";
import { percentPaise } from "../src/modules/commercial/rules.js";

it("rounds paise half up with exact integer arithmetic", () => {
  expect(percentPaise(199, 5000)).toBe(100);
  expect(percentPaise(101, 2500)).toBe(25);
});

describe.runIf(process.env.RUN_STUDENT_DB_TESTS === "1")("Phase 8 commercial ledger", () => {
  const db = new PrismaClient();
  const app = express();
  const slug = "qa-" + randomUUID();
  const people = new Map<string, { id: string; name: string; email: string; role: Role; emailVerified: true; twoFactorEnabled: boolean }>(
    ([["admin", "ADMIN"], ["super", "SUPER_ADMIN"], ["student", "STUDENT"], ["other", "STUDENT"], ["counsellor", "COUNSELLOR"]] as const)
      .map(([name, role]) => [name, { id: randomUUID(), name, role, email: name + "-" + slug + "@example.test", emailVerified: true, twoFactorEnabled: true }]),
  );
  const auth: PortalAuthorization = async (req, res, portal) => {
    const actor = people.get(req.get("X-Actor") ?? "");
    if (!actor || !(portal === "admin" ? ["ADMIN", "SUPER_ADMIN"].includes(actor.role) : actor.role.toLowerCase() === portal)) {
      res.sendStatus(403); return;
    }
    return actor;
  };
  app.use(express.json());
  mountCommercial(app, db, auth);
  mountStudentPortal(app, db, auth);
  const api = request(app);
  const as = (name: string) => ({ "X-Actor": name });
  const office = "/api/v1/admin/commercial";
  const portal = "/api/v1/student/commercial";
  const staff = "/api/v1/counsellor/commercial";
  const draft = { name: "QA package", slug, shortDescription: "Temporary QA summary", description: "Temporary QA description", category: "QA category",
    stream: "QA stream", year: null, pricePaise: 12000, validityDays: 30, sessions: 1, benefits: [], exclusions: "", eligibility: "",
    appointmentBenefits: "", terms: "Temporary QA terms", termsVersion: "v1", public: true, order: 100 };
  let profileId: string, counsellorId: string, planId: string, versionId: string, enrolmentId: string, paymentId: string;
  const plan = () => "/enrolments/" + enrolmentId;
  const enrol = () => ({ requestKey: randomUUID(), planId, versionId, studentId: profileId, startsAt: new Date(Date.now() - 86400000).toISOString(),
    termsAcceptance: "QA acceptance", discount: { fixedPaise: 2000, reason: "QA approved concession" },
    equalDueDates: [new Date(Date.now() - 86400000).toISOString(), new Date(Date.now() + 86400000 * 10).toISOString()] });

  beforeAll(async () => {
    await db.user.createMany({ data: [...people.values()] });
    profileId = (await db.studentProfile.create({ data: { userId: people.get("student")!.id, firstName: "QA student" } })).id;
    counsellorId = (await db.counsellorProfile.create({ data: { userId: people.get("counsellor")!.id, displayName: "QA counsellor" } })).id;
    await db.counsellorAssignment.create({ data: { studentId: profileId, counsellorId } });
  });
  afterAll(async () => {
    if (profileId) {
      const where = { studentPlan: { studentId: profileId } };
      await db.planUsage.deleteMany({ where });
      await db.meeting.deleteMany({ where: { studentId: profileId } });
      await db.planCreditAllocation.deleteMany({ where: { instalment: where } });
      await db.planCredit.deleteMany({ where });
      await db.paymentAllocation.deleteMany({ where: { payment: where } });
      await db.planRefund.deleteMany({ where: { payment: where } });
      await db.payment.deleteMany({ where });
      await db.planAmendment.deleteMany({ where });
      await db.planInstalment.deleteMany({ where });
      await db.studentPlan.deleteMany({ where: { studentId: profileId } });
    }
    await db.packageVersion.deleteMany({ where: { plan: { slug } } });
    await db.counsellingPlan.deleteMany({ where: { slug } });
    const ids = [...people.values()].map(actor => actor.id);
    await db.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it("publishes immutable versions and validates schedules, snapshots and role scopes", async () => {
    await api.put(office + "/packages").set(as("student")).send(draft).expect(403);
    await api.put(office + "/packages").set(as("admin")).send(draft).expect(204);
    expect((await api.get("/api/v1/public/packages")).body.some((item: { slug: string }) => item.slug === slug)).toBe(false);
    await api.post(office + "/packages/" + slug + "/publish").set(as("admin")).send({ approved: true }).expect(204);
    const row = await db.counsellingPlan.findUniqueOrThrow({ where: { slug }, include: { versions: true } });
    planId = row.id; versionId = row.versions[0].id;
    await api.post(office + "/enrolments").set(as("admin")).send({ ...enrol(), equalDueDates: [], instalments: [{ amountPaise: 3, dueAt: new Date().toISOString() }] }).expect(422);
    const input = enrol();
    enrolmentId = (await api.post(office + "/enrolments").set(as("admin")).send(input).expect(201)).body.id;
    expect((await api.post(office + "/enrolments").set(as("admin")).send(input).expect(201)).body.id).toBe(enrolmentId);
    await api.get(portal + plan()).set(as("other")).expect(404);
    const scoped = await api.get(staff + plan()).set(as("counsellor")).expect(200);
    expect(scoped.body).not.toHaveProperty("payments");
    expect(scoped.body).not.toHaveProperty("outstanding");
    await api.put(office + "/packages").set(as("admin")).send({ ...draft, pricePaise: 99000 }).expect(204);
    expect((await api.get("/api/v1/public/packages")).body.find((item: { slug: string }) => item.slug === slug).pricePaise).toBe(12000);
    await api.post(office + "/packages/" + slug + "/publish").set(as("admin")).send({ approved: true }).expect(204);
    const student = await api.get(portal + plan()).set(as("student")).expect(200);
    expect(student.body.contracted).toBe(10000);
    expect(student.body.version).toBe(1);
  });

  it("verifies an offline claim once, allocates it exactly, and restricts receipts", async () => {
    await api.patch(office + plan() + "/status").set(as("admin")).send({ status: "ACTIVE" }).expect(409);
    const input = { requestKey: randomUUID(), amountPaise: 7500, method: "UPI", providerReference: slug, paidAt: new Date(Date.now() - 1000).toISOString() };
    paymentId = (await api.post(portal + plan() + "/payments").set(as("student")).send(input).expect(201)).body.id;
    expect((await api.post(portal + plan() + "/payments").set(as("student")).send(input).expect(201)).body.id).toBe(paymentId);
    await api.get(portal + "/receipts/" + paymentId).set(as("student")).expect(404);
    expect((await api.get(portal + plan()).set(as("student"))).body.gross).toBe(0);
    await api.post(office + "/payments/" + paymentId + "/verify").set(as("counsellor")).send({ evidenceChecked: true }).expect(403);
    await api.post(office + "/payments/" + paymentId + "/verify").set(as("admin")).send({ evidenceChecked: true }).expect(204);
    await api.post(office + "/payments/" + paymentId + "/verify").set(as("admin")).send({ evidenceChecked: true }).expect(204);
    const receipt = await api.get(portal + "/receipts/" + paymentId).set(as("student")).expect(200);
    expect(receipt.body.amountPaise).toBe(7500);
    await api.get(portal + "/receipts/" + paymentId).set(as("other")).expect(404);
    const detail = (await api.get(portal + plan()).set(as("student"))).body;
    expect(detail.instalments.map((item: { outstanding: number }) => item.outstanding)).toEqual([0, 2500]);
    await api.patch(office + plan() + "/status").set(as("admin")).send({ status: "ACTIVE" }).expect(204);
  });

  it("reserves once, releases on cancellation and consumes a completed package booking", async () => {
    const create = (days: number) => db.studentAppointmentSlot.create({ data: { counsellorId, startsAt: new Date(Date.now() + days * 86400000), durationMinutes: 30, mode: "PHONE" } });
    const [one, two] = await Promise.all([create(2), create(3)]);
    const path = "/api/v1/student/portal/appointments";
    const book = (slotId: string) => api.post(path).set(as("student")).send({ slotId, packageId: enrolmentId });
    const concurrent = await Promise.all([book(one.id), book(two.id)]);
    expect(concurrent.map(item => item.status).sort()).toEqual([201, 409]);
    const booking = concurrent.find(item => item.status === 201)!;
    await api.post(path + "/" + booking.body.id + "/cancel").set(as("student")).send({}).expect(204);
    const free = concurrent[0].status === 201 ? two : one;
    const next = await book(free.id);
    expect(next.status).toBe(201);
    await db.meeting.update({ where: { id: next.body.id }, data: { status: "COMPLETED" } });
    expect((await api.get(portal + plan()).set(as("student")).expect(200)).body.sessions).toEqual({ capacity: 1, consumed: 1, reserved: 0 });
  });

  it("keeps refunds, credits and collections distinct", async () => {
    const refund = { paymentId, requestKey: randomUUID(), amountPaise: 2000, reference: slug + "-refund", reason: "QA approved refund", sent: true };
    await api.post(office + "/refunds").set(as("admin")).send(refund).expect(403);
    await api.post(office + "/refunds").set(as("super")).send(refund).expect(201);
    await api.post(office + "/refunds").set(as("super")).send(refund).expect(201);
    await api.post(office + plan() + "/credits").set(as("super")).send({ requestKey: randomUUID(), kind: "CREDIT", amountPaise: 500, reason: "QA approved credit" }).expect(201);
    const detail = (await api.get(portal + plan()).set(as("student")).expect(200)).body;
    expect([detail.gross, detail.refunds, detail.net, detail.credits, detail.outstanding]).toEqual([7500, 2000, 5500, 500, 4000]);
    const range = { from: new Date(Date.now() - 86400000).toISOString(), until: new Date(Date.now() + 86400000).toISOString(), packageId: planId };
    const report = await api.get(office + "/report").set(as("admin")).query(range).expect(200);
    expect([report.body.gross, report.body.refunds, report.body.net, report.body.outstanding]).toEqual([7500, 2000, 5500, 4000]);
  });

  it("replays rejected claims and settles a refund balance after service completion", async () => {
    const input = { requestKey: randomUUID(), amountPaise: 4000, method: "UPI", providerReference: slug + "-final", paidAt: new Date(Date.now() - 1000).toISOString() };
    const submit = (data: typeof input) => api.post(portal + plan() + "/payments").set(as("student")).send(data);
    const rejected = await submit(input).expect(201);
    await api.post(office + "/payments/" + rejected.body.id + "/reject").set(as("admin")).send({ reason: "QA evidence mismatch" }).expect(204);
    expect((await submit(input).expect(201)).body.id).toBe(rejected.body.id);
    await submit({ ...input, providerReference: "other-reference" }).expect(409);
    const accepted = await submit({ ...input, requestKey: randomUUID() }).expect(201);
    const verify = (key: string) => api.post(office + "/payments/" + key + "/verify").set(as("admin")).send({ evidenceChecked: true });
    await verify(accepted.body.id).expect(204);
    await api.patch(office + plan() + "/status").set(as("admin")).send({ status: "COMPLETED" }).expect(204);
    await api.post(office + "/refunds").set(as("super")).send({ paymentId: accepted.body.id, requestKey: randomUUID(), amountPaise: 250,
      reference: slug + "-final-refund", reason: "QA returned collection", sent: true }).expect(201);
    const repaid = await submit({ ...input, requestKey: randomUUID(), amountPaise: 250, providerReference: slug + "-repay" }).expect(201);
    await verify(repaid.body.id).expect(204);
    const detail = await api.get(portal + plan()).set(as("student")).expect(200);
    expect([detail.body.status, detail.body.outstanding]).toEqual(["COMPLETED", 0]);
  });
});
