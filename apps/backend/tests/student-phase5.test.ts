import { createHash, randomBytes, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { mountStudentPortal } from "../src/modules/student/routes.js";

describe.runIf(process.env.RUN_STUDENT_DB_TESTS === "1")("Phase 5 student portal", () => {
  const db = new PrismaClient();
  const app = express();
  const key = randomUUID();
  const actors = new Map([
    ["ada", "STUDENT"], ["lee", "STUDENT"], ["admin", "ADMIN"], ["staff", "COUNSELLOR"],
  ].map(([label, role]) => [label, {
    id: randomUUID(), name: label, email: `${label}-${key}@example.test`,
    role: role as "STUDENT" | "ADMIN" | "COUNSELLOR", emailVerified: true as const, twoFactorEnabled: true,
  }]));
  const authorize: PortalAuthorization = async (req, res, portal) => {
    const actor = actors.get(req.get("X-Test-Actor") ?? "");
    if (!actor) { res.sendStatus(401); return; }
    if (actor.role.toLowerCase() !== portal) { res.sendStatus(403); return; }
    return actor;
  };
  app.use(express.json());
  mountStudentPortal(app, db, authorize);
  const api = request(app);
  const path = "/api/v1/student/portal";
  const office = "/api/v1/admin/crm/portal-slots";
  const actor = (name: string) => ({ "X-Test-Actor": name });
  const actorIds = [...actors.values()].map(value => value.id);
  let collegeId: string, unverifiedId: string, counsellorId: string, adaId: string, leeId: string, courseId: string;

  beforeAll(async () => {
    await db.user.createMany({ data: [...actors.values()] });
    counsellorId = (await db.counsellorProfile.create({ data: { userId: actors.get("staff")!.id, displayName: "QA counsellor" } })).id;
    adaId = (await db.studentProfile.create({ data: { userId: actors.get("ada")!.id, firstName: "Ada" } })).id;
    leeId = (await db.studentProfile.create({ data: { userId: actors.get("lee")!.id, firstName: "Lee" } })).id;
    const college = { name: "QA temporary catalogue record", city: "Akola", state: "Maharashtra", type: "Private" };
    collegeId = (await db.college.create({ data: { ...college, slug: key, lastVerifiedAt: new Date() } })).id;
    unverifiedId = (await db.college.create({ data: { ...college, slug: key + "-internal" } })).id;
    courseId = (await db.crmCourse.create({ data: { name: "QA temporary " + key } })).id;
  });

  afterAll(async () => {
    await db.meeting.deleteMany({ where: { studentId: { in: [adaId, leeId].filter(Boolean) } } });
    await db.crmApplication.deleteMany({ where: { studentId: { in: [adaId, leeId].filter(Boolean) } } });
    await db.lead.deleteMany({ where: { email: { in: [...actors.values()].map(value => value.email) } } });
    await db.auditLog.deleteMany({ where: { actorId: { in: actorIds } } });
    await db.user.deleteMany({ where: { id: { in: actorIds } } });
    await db.college.deleteMany({ where: { slug: { in: [key, key + "-internal"] } } });
    if (courseId) await db.crmCourse.deleteMany({ where: { id: courseId } });
    await db.$disconnect();
  });

  it("keeps the existing profile identity and requires student scope and guidance consent", async () => {
    await api.get(path + "/profile").expect(401);
    await api.get(path + "/profile").set(actor("staff")).expect(403);
    await api.get(office).set(actor("ada")).expect(403);
    const profile = { firstName: "Ada", lastName: "", city: "Akola", state: "Maharashtra", examName: "", marksPercent: null, draft: { step: 3, states: "Maharashtra" }, complete: false };
    await api.put(path + "/profile").set(actor("ada")).send(profile).expect(204);
    const draft = await api.get(path + "/profile").set(actor("ada")).expect(200);
    expect(draft.body.profile.portalDraft.step).toBe(3);
    expect(draft.body.profile.onboardingCompletedAt).toBeNull();
    await api.put(path + "/profile").set(actor("ada")).send({ ...profile, complete: true }).expect(422);
    await api.put(path + "/profile").set(actor("ada")).send({ ...profile, complete: true, consent: true }).expect(204);
    expect((await db.studentProfile.findUniqueOrThrow({ where: { id: adaId } })).onboardingCompletedAt).toBeInstanceOf(Date);
    const form = { phone: "1234567890", message: "QA callback request", consent: false };
    await api.post(path + "/guidance").set(actor("ada")).send(form).expect(422);
    const first = await api.post(path + "/guidance").set(actor("ada")).send({ ...form, consent: true }).expect(201);
    const second = await api.post(path + "/guidance").set(actor("ada")).send({ ...form, consent: true }).expect(200);
    expect(second.body.id).toBe(first.body.id);
  });

  it("links an invitation only to the intended verified account and preserves the profile", async () => {
    const code = randomBytes(24).toString("base64url");
    const lead = await db.lead.create({ data: {
      name: "QA invitation fixture", phone: "1234567890", email: actors.get("ada")!.email, status: "QUALIFIED",
    } });
    const invite = await db.verification.create({ data: {
      id: "megas-crm-invite:" + lead.id, identifier: "megas-crm-invite:" + createHash("sha256").update(code).digest("hex"),
      value: actors.get("ada")!.email, expiresAt: new Date(Date.now() + 60_000),
    } });
    try {
      await api.post(path + "/invitation").set(actor("lee")).send({ code }).expect(404);
      await api.post(path + "/invitation").set(actor("ada")).send({ code }).expect(204);
      await api.post(path + "/invitation").set(actor("ada")).send({ code }).expect(204);
      expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).convertedStudentId).toBe(adaId);
    } finally {
      await db.verification.delete({ where: { id: invite.id } });
    }
  });

  it("persists shortlist and transactional choice order without revealing cross-student records", async () => {
    await api.get(path + "/colleges/" + unverifiedId).set(actor("ada")).expect(404);
    await api.put(path + "/shortlist/" + collegeId).set(actor("ada")).send({ notes: "Private planning notes" }).expect(204);
    expect((await api.get(path + "/shortlist").set(actor("lee"))).body).toEqual([]);
    const choice = { collegeId, course: "", notes: "" };
    await api.post(path + "/choices").set(actor("ada")).send({ name: "Temporary QA list", choices: [choice, { ...choice, course: "Second" }] }).expect(201);
    const [list] = (await api.get(path + "/choices").set(actor("ada"))).body;
    await api.put(path + "/choices/" + list.id).set(actor("lee")).send({ name: "Other list", choices: [] }).expect(404);
    await api.put(path + "/choices/" + list.id).set(actor("ada")).send({ name: list.name, choices: [{ ...choice, course: "Second" }, choice] }).expect(204);
    expect((await api.get(path + "/choices").set(actor("ada"))).body[0].choices[0].course).toBe("Second");
  });

  it("projects CRM updates into private admissions and notifications; scopes reminder writes", async () => {
    const application = await db.crmApplication.create({ data: { studentId: adaId, collegeId, courseId, cycle: 2026, notes: "Internal QA note" } });
    await api.get(path + "/applications/" + application.id).set(actor("lee")).expect(404);
    const detail = await api.get(path + "/applications/" + application.id).set(actor("ada")).expect(200);
    expect(detail.body).not.toHaveProperty("notes");
    await db.crmApplication.update({ where: { id: application.id }, data: { status: "SUBMITTED" } });
    const listing = await api.get(path + "/notifications").set(actor("ada")).expect(200);
    expect(listing.body.items.map((item: { kind: string }) => item.kind)).toContain("APPLICATION_UPDATED");
    await api.patch(path + "/notifications/" + listing.body.items[0].id).set(actor("lee")).expect(404);
    await api.post(path + "/notifications/read-all").set(actor("ada")).expect(204);
    expect((await api.get(path + "/notifications").set(actor("ada"))).body.unread).toBe(0);
    const reminder = await api.post(path + "/reminders").set(actor("ada")).send({ title: "Temporary QA reminder", startsAt: new Date().toISOString() }).expect(201);
    await api.delete(path + "/reminders/" + reminder.body.id).set(actor("lee")).expect(404);
  });

  it("allows only one concurrent booking and restricts appointment changes to the owner", async () => {
    await db.counsellorAssignment.createMany({ data: [adaId, leeId].map(studentId => ({ studentId, counsellorId })) });
    const input = { counsellorId, startsAt: new Date(Date.now() + 86400000).toISOString(), durationMinutes: 30, mode: "PHONE" };
    await api.post(office).set(actor("admin")).send(input).expect(201);
    const [slot] = (await api.get(path + "/slots").set(actor("ada")).expect(200)).body;
    const outcomes = await Promise.all(["ada", "lee"].map(name => api.post(path + "/appointments").set(actor(name)).send({ slotId: slot.id })));
    expect(outcomes.map(result => result.status).sort()).toEqual([201, 409]);
    const winner = outcomes[0].status === 201 ? 0 : 1;
    const meeting = outcomes[winner].body.id;
    await api.post(path + "/appointments/" + meeting + "/cancel").set(actor(winner ? "ada" : "lee")).expect(404);
    await api.post(office).set(actor("admin")).send({ ...input, startsAt: new Date(Date.now() + 172800000).toISOString() }).expect(201);
    const who = actor(winner ? "lee" : "ada");
    const [replacement] = (await api.get(path + "/slots").set(who).expect(200)).body;
    await api.post(path + "/appointments").set(who).send({ slotId: replacement.id, replaces: meeting }).expect(201);
    expect((await db.meeting.findUniqueOrThrow({ where: { id: meeting } })).status).toBe("CANCELLED");
  });
});
