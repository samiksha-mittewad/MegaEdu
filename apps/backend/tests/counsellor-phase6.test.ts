import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { PrismaClient, type Role } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { mountCounsellorWorkspace } from "../src/modules/counsellor/routes.js";

describe.runIf(process.env.RUN_STUDENT_DB_TESTS === "1")("Phase 6 counsellor workspace", () => {
  const db = new PrismaClient();
  const app = express();
  const fixture = randomUUID();
  const people = new Map<string, { id: string; name: string; email: string; role: Role; emailVerified: true; twoFactorEnabled: boolean }>(
    ([["owner", "COUNSELLOR"], ["other", "COUNSELLOR"], ["student", "STUDENT"], ["peer", "STUDENT"]] as const).map(([name, role]) =>
      [name, { id: randomUUID(), name, email: `${name}-${fixture}@example.test`, role, emailVerified: true, twoFactorEnabled: true }]),
  );
  const authorize: PortalAuthorization = async (req, res, portal) => {
    const actor = people.get(req.get("X-Actor") ?? "");
    if (!actor) { res.sendStatus(401); return; }
    if (actor.role.toLowerCase() !== portal) { res.sendStatus(403); return; }
    return actor;
  };
  app.use(express.json());
  mountCounsellorWorkspace(app, db, authorize);
  const api = request(app);
  const actor = (name: string) => ({ "X-Actor": name });
  const staff = "/api/v1/counsellor/crm/workspace";
  const student = "/api/v1/student/portal/guidance/entries";
  let profileId: string, assignmentId: string, collegeId: string;
  const courseIds: string[] = [];
  const baseEntry = { title: "Temporary QA guidance", body: "Temporary QA content" };
  const entries = () => `${staff}/students/${profileId}/entries`;

  beforeAll(async () => {
    await db.user.createMany({ data: [...people.values()] });
    const profile = await db.studentProfile.create({ data: { userId: people.get("student")!.id, firstName: "QA student" } });
    profileId = profile.id;
    const counsellor = await db.counsellorProfile.create({ data: { userId: people.get("owner")!.id, displayName: "QA counsellor" } });
    assignmentId = (await db.counsellorAssignment.create({ data: { studentId: profileId, counsellorId: counsellor.id } })).id;
    collegeId = (await db.college.create({ data: { name: "QA verified directory record", slug: fixture, city: "Akola", state: "Maharashtra", type: "QA", lastVerifiedAt: new Date() } })).id;
  });
  afterAll(async () => {
    const userIds = [...people.values()].map(user => user.id);
    if (profileId) {
      await db.meeting.deleteMany({ where: { studentId: profileId } });
      await db.crmApplication.deleteMany({ where: { studentId: profileId } });
    }
    await db.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    if (collegeId) await db.college.delete({ where: { id: collegeId } });
    await db.crmCourse.deleteMany({ where: { id: { in: courseIds } } });
    await db.$disconnect();
  });

  it("requires an active assignment and projects only explicitly shared content", async () => {
    await api.get(staff + "/students/" + profileId).expect(401);
    await api.get(staff + "/students/" + profileId).set(actor("student")).expect(403);
    await api.get(staff + "/students/" + profileId).set(actor("other")).expect(404);
    await api.post(entries()).set(actor("other")).send({ ...baseEntry, kind: "NOTE" }).expect(404);
    await api.post(entries()).set(actor("owner")).send({ ...baseEntry, kind: "NOTE", body: "Private staff note" }).expect(201);
    await api.post(entries()).set(actor("owner")).send({
      ...baseEntry, kind: "SESSION", visible: true, details: { type: "Initial", assessment: "Internal assessment" },
    }).expect(201);
    const items = (await api.get(student).set(actor("student")).expect(200)).body;
    expect(items).toHaveLength(1);
    expect(items[0]).not.toHaveProperty("details");
    expect(JSON.stringify(items)).not.toMatch(/Private staff note|Internal assessment/);
    expect((await api.get(student).set(actor("peer")).expect(200)).body).toEqual([]);
  });

  it("guards completion, records recommendation responses and requires explicit choice sharing", async () => {
    const task = { ...baseEntry, kind: "TASK", visible: true, dueAt: new Date(Date.now() + 86400000).toISOString(), priority: "HIGH" };
    const makeTask = async (studentOwned: boolean) => (await api.post(entries()).set(actor("owner")).send({ ...task, studentOwned }).expect(201)).body.data.id;
    const staffTask = await makeTask(false);
    const ownTask = await makeTask(true);
    await api.patch(student + "/" + staffTask).set(actor("student")).send({ action: "complete" }).expect(404);
    await api.patch(student + "/" + ownTask).set(actor("student")).send({ action: "complete" }).expect(204);
    expect((await db.counsellingEntry.findUniqueOrThrow({ where: { id: ownTask } })).completedAt).toBeInstanceOf(Date);
    const rec = await api.post(entries()).set(actor("owner")).send({ ...baseEntry, kind: "RECOMMENDATION", collegeId, priority: "HIGH", visible: true }).expect(201);
    await api.patch(student + "/" + rec.body.data.id).set(actor("student")).send({ action: "interested" }).expect(204);
    const staffAlerts = (await api.get(staff + "/notifications").set(actor("owner")).expect(200)).body.data;
    expect(staffAlerts.items.some((item: { kind: string }) => item.kind === "GUIDANCE_RESPONSE")).toBe(true);
    await api.patch(staff + "/notifications/" + staffAlerts.items[0].id).set(actor("other")).expect(404);
    await api.post(staff + "/notifications/read-all").set(actor("owner")).expect(204);
    expect((await api.get(staff + "/notifications").set(actor("owner")).expect(200)).body.data.unread).toBe(0);
    expect((await api.get(staff + "/dashboard").set(actor("owner")).expect(200)).body.data.responses[0].response).toBe("interested");
    const list = await db.studentChoiceList.create({ data: { studentId: profileId, name: "QA choice list" } });
    const proposal = { ...baseEntry, kind: "PREFERENCE_PROPOSAL", choiceListId: list.id, visible: true, order: [2, 1] };
    await api.post(entries()).set(actor("owner")).send(proposal).expect(404);
    await db.studentChoiceList.update({ where: { id: list.id }, data: { sharedAssignmentId: assignmentId } });
    await db.studentChoice.createMany({ data: [{ listId: list.id, collegeId, position: 0, course: "First" }, { listId: list.id, collegeId, position: 1, course: "Second" }] });
    const proposed = await api.post(entries()).set(actor("owner")).send(proposal).expect(201);
    await api.patch(student + "/" + proposed.body.data.id).set(actor("peer")).send({ action: "accepted" }).expect(404);
    await api.patch(student + "/" + proposed.body.data.id).set(actor("student")).send({ action: "accepted" }).expect(204);
    expect((await db.studentChoice.findFirstOrThrow({ where: { listId: list.id }, orderBy: { position: "asc" } })).course).toBe("Second");
    const stale = await api.post(entries()).set(actor("owner")).send(proposal).expect(201);
    await db.studentChoice.updateMany({ where: { listId: list.id, position: 0 }, data: { notes: "My newer plan" } });
    await api.patch(student + "/" + stale.body.data.id).set(actor("student")).send({ action: "accepted" }).expect(409);
  });

  it("shares the existing appointment and application records and blocks verification by counsellors", async () => {
    const path = `${staff}/students/${profileId}/appointments`;
    const params = { title: "QA counselling appointment", startsAt: new Date(Date.now() + 86400000).toISOString(), durationMinutes: 30, mode: "PHONE" };
    const meeting = await api.post(path).set(actor("owner")).send(params).expect(201);
    await api.post(path).set(actor("owner")).send(params).expect(409);
    await api.patch(path + "/" + meeting.body.data.id).set(actor("owner")).send({ status: "COMPLETED" }).expect(409);
    await api.patch(path + "/" + meeting.body.data.id).set(actor("owner")).send({ ...params, startsAt: new Date(Date.now() + 172800000).toISOString() }).expect(204);
    expect((await db.meeting.findUniqueOrThrow({ where: { id: meeting.body.data.id } })).studentId).toBe(profileId);
    const course = await db.crmCourse.create({ data: { name: "QA course " + fixture } });
    courseIds.push(course.id);
    await api.post(`${staff}/students/${profileId}/applications`).set(actor("owner")).send({ collegeId, courseId: course.id, cycle: 2026, status: "CONFIRMED" }).expect(422);
    const appRecord = await api.post(`${staff}/students/${profileId}/applications`).set(actor("owner")).send({ collegeId, courseId: course.id, cycle: 2026 }).expect(201);
    expect((await db.crmApplication.findUniqueOrThrow({ where: { id: appRecord.body.data.id } })).status).toBe("EXPLORING");
    const docPath = `${staff}/students/${profileId}/requirements`;
    await api.post(docPath).set(actor("owner")).send({ title: "QA scorecard", instructions: "Send the temporary scorecard." }).expect(201);
    expect(await db.studentDocumentRequirement.count({ where: { studentId: profileId } })).toBe(1);
    await db.counsellorAssignment.update({ where: { id: assignmentId }, data: { endedAt: new Date() } });
    await api.get(staff + "/students/" + profileId).set(actor("owner")).expect(404);
    await api.patch(path + "/" + meeting.body.data.id).set(actor("owner")).send({ status: "CANCELLED" }).expect(404);
  });
});
