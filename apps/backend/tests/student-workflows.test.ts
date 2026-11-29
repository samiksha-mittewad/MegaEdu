import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { PrismaClient, type Role } from "@prisma/client";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { deliverOfficialDeadlineReminders } from "../src/modules/student/deadlines.js";
import { mountStudentPortal } from "../src/modules/student/routes.js";
import { mountStudentServices } from "../src/modules/student/student-services.js";

describe.runIf(process.env.RUN_STUDENT_DB_TESTS === "1")("Student follow-up workflows", () => {
  const db = new PrismaClient();
  const fixture = randomUUID();
  const identities = new Map<string, { id: string; email: string; name: string; role: Role; emailVerified: true; twoFactorEnabled: boolean }>(
    ([["student", "STUDENT"], ["other", "STUDENT"], ["admin", "ADMIN"], ["counsellor", "COUNSELLOR"], ["newCounsellor", "COUNSELLOR"]] as const)
      .map(([name, role]) => [name, { id: randomUUID(), email: `${name.toLowerCase()}-${fixture}@example.test`, name, role, emailVerified: true, twoFactorEnabled: true }]),
  );
  const authorize: PortalAuthorization = async (req, res, portal) => {
    const actor = identities.get(req.get("X-Test-Actor") ?? "");
    if (!actor) { res.sendStatus(401); return; }
    if (actor.role.toLowerCase() !== portal) { res.sendStatus(403); return; }
    return actor;
  };
  const actor = (name: string) => ({ "X-Test-Actor": name });
  const student = "/api/v1/student/portal";
  const office = "/api/v1/admin/crm/student-services";
  const records = "/api/v1/records/student";
  const counselling = "/api/v1/counsellor/crm/student-services";
  const app = express();
  app.use(express.json());
  mountStudentPortal(app, db, authorize);
  mountStudentServices(app, db, authorize);
  const api = request(app);
  let directory: string;
  let studentId: string;
  let otherStudentId: string;
  const resources: string[] = [];
  const deadlines: string[] = [];
  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "student-workflows-"));
    process.env.STUDENT_DOCUMENT_DIR = directory;
    const { mountStudentRecords } = await import("../src/student-records.js");
    mountStudentRecords(app, db, authorize);
    await db.user.createMany({ data: [...identities.values()] });
    const newProfile = (name: string) => db.studentProfile.create({ data: { userId: identities.get(name)!.id, firstName: name } });
    studentId = (await newProfile("student")).id;
    otherStudentId = (await newProfile("other")).id;
  });
  afterAll(async () => {
    const actorIds = [...identities.values()].map(user => user.id);
    await db.auditLog.deleteMany({ where: { actorId: { in: actorIds } } });
    await db.studentResource.deleteMany({ where: { id: { in: resources } } });
    await db.studentOfficialDeadline.deleteMany({ where: { id: { in: deadlines } } });
    await db.user.deleteMany({ where: { id: { in: actorIds } } });
    await db.$disconnect();
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it("scopes checklist requests and links only one replacement while retaining the original", async () => {
    const requirement = { studentId, title: "QA transcript", instructions: "Upload the signed test transcript." };
    await api.post(office + "/requirements").set(actor("student")).send(requirement).expect(403);
    const created = await api.post(office + "/requirements").set(actor("admin")).send(requirement).expect(201);
    const key = created.body.data.id;
    expect((await api.get(student + "/services/requirements").set(actor("other")).expect(200)).body).toEqual([]);
    expect((await api.get(student + "/services/requirements").set(actor("student")).expect(200)).body[0].id).toBe(key);
    const pdf = (name: string, path: string) => api.post(records + path).set(actor(name)).set("X-File-Name", "test.pdf")
      .set("Content-Type", "application/pdf").send(Buffer.from("%PDF-1.4\n%%EOF\n"));
    await pdf("other", `/requirements/${key}/upload`).expect(404);
    expect(await readdir(directory)).toEqual([]);
    const initial = await Promise.all([pdf("student", `/requirements/${key}/upload`), pdf("student", `/requirements/${key}/upload`)]);
    expect(initial.map(result => result.status).sort()).toEqual([201, 409]);
    const original = await db.studentDocument.findFirstOrThrow({ where: { requirementId: key } });
    const path = `/documents/${original.id}/replace`;
    await pdf("student", path).expect(409);
    await db.studentDocument.update({ where: { id: original.id }, data: { status: "REPLACEMENT_REQUESTED" } });
    await pdf("other", path).expect(404);
    const attempts = await Promise.all([pdf("student", path), pdf("student", path)]);
    expect(attempts.map(result => result.status).sort()).toEqual([201, 409]);
    const replacement = await db.studentDocument.findUniqueOrThrow({ where: { replacesId: original.id } });
    expect(replacement.requirementId).toBe(key);
    const checklist = await api.get(student + "/services/requirements").set(actor("student")).expect(200);
    expect(checklist.body[0].documents.map((doc: { id: string }) => doc.id)).toEqual([replacement.id]);
    await api.delete(office + "/requirements/" + key).set(actor("admin")).expect(204);
    expect((await api.get(student + "/services/requirements").set(actor("student")).expect(200)).body).toEqual([]);
    await api.get(records + "/documents/" + original.id).set(actor("student")).expect(200);
    await api.get(records + "/documents/" + replacement.id).set(actor("other")).expect(404);
    expect(await readdir(directory)).toHaveLength(2);
  });

  it("immediately limits choice shares to the assigned counsellor and revokes them on reassignment", async () => {
    const createCounsellor = (name: string) => db.counsellorProfile.create({ data: { userId: identities.get(name)!.id, displayName: name } });
    const [current, next] = await Promise.all([createCounsellor("counsellor"), createCounsellor("newCounsellor")]);
    const list = await db.studentChoiceList.create({ data: { studentId, name: "QA student plan" } });
    const sharePath = student + "/services/choices/" + list.id + "/share";
    await api.put(sharePath).set(actor("other")).send({ share: true }).expect(404);
    await api.put(sharePath).set(actor("student")).send({ share: true }).expect(409);
    const assignment = await db.counsellorAssignment.create({ data: { studentId, counsellorId: current.id } });
    const listFor = async (name: string) => (await api.get(counselling + "/choices").set(actor(name)).expect(200)).body.data;
    await api.put(sharePath).set(actor("student")).send({ share: true }).expect(204);
    expect((await listFor("counsellor")).map((entry: { id: string }) => entry.id)).toEqual([list.id]);
    expect(await listFor("newCounsellor")).toEqual([]);
    await api.put(sharePath).set(actor("student")).send({ share: false }).expect(204);
    expect(await listFor("counsellor")).toEqual([]);
    await api.put(sharePath).set(actor("student")).send({ share: true }).expect(204);
    await db.$transaction([
      db.counsellorAssignment.update({ where: { id: assignment.id }, data: { endedAt: new Date() } }),
      db.counsellorAssignment.create({ data: { studentId, counsellorId: next.id } }),
    ]);
    expect(await listFor("counsellor")).toEqual([]);
    expect(await listFor("newCounsellor")).toEqual([]);
  });

  it("searches approved resources and keeps drafts out of student responses", async () => {
    const content = { title: "Test guide " + fixture, category: "Admissions " + fixture, summary: "Temporary test resource", sourceUrl: "https://example.test/guide" };
    await api.post(office + "/resources").set(actor("admin")).send({ ...content, sourceUrl: "javascript:alert(1)", approved: true }).expect(422);
    for (const approved of [false, true]) {
      const created = await api.post(office + "/resources").set(actor("admin")).send({ ...content, approved }).expect(201);
      resources.push(created.body.data.id);
    }
    const path = student + "/services/resources?q=" + fixture;
    const found = await api.get(path).set(actor("student")).expect(200);
    expect(found.body.items.map((item: { id: string }) => item.id)).toEqual([resources[1]]);
    await api.patch(office + "/resources/" + resources[1]).set(actor("admin")).send({ approved: false }).expect(204);
    expect((await api.get(path).set(actor("student")).expect(200)).body.total).toBe(0);
  });

  it("delivers one in-app reminder per student and hides it after the deadline is withdrawn", async () => {
    const now = new Date();
    const future = (days: number) => new Date(now.getTime() + days * 86400000).toISOString();
    const event = { title: "QA official deadline", authority: "QA authority", sourceUrl: "https://example.test/notice", dueAt: future(4) };
    await api.post(office + "/deadlines").set(actor("admin")).send({ ...event, verifiedSource: false }).expect(422);
    for (const dueAt of [future(4), future(10)]) {
      const created = await api.post(office + "/deadlines").set(actor("admin")).send({ ...event, dueAt, verifiedSource: true }).expect(201);
      deadlines.push(created.body.data.id);
    }
    await Promise.all([deliverOfficialDeadlineReminders(db, now), deliverOfficialDeadlineReminders(db, now)]);
    const rows = await db.studentNotification.findMany({ where: { deadlineId: { in: deadlines }, studentId: { in: [studentId, otherStudentId] } } });
    expect(rows).toHaveLength(2);
    expect(rows.every(row => row.deadlineId === deadlines[0])).toBe(true);
    expect((await api.get(student + "/notifications").set(actor("student")).expect(200)).body.items.some(
      (item: { deadline: { title: string } | null }) => item.deadline?.title === event.title,
    )).toBe(true);
    await api.delete(office + "/deadlines/" + deadlines[0]).set(actor("admin")).expect(204);
    expect((await api.get(student + "/services/deadlines").set(actor("student")).expect(200)).body.some(
      (item: { id: string }) => item.id === deadlines[0],
    )).toBe(false);
    expect((await api.get(student + "/notifications").set(actor("student")).expect(200)).body.items.some(
      (item: { deadline: { title: string } | null }) => item.deadline?.title === event.title,
    )).toBe(false);
  });
});
