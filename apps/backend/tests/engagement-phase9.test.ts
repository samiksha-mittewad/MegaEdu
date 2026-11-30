import { randomUUID } from "node:crypto";
import { PrismaClient, type Role } from "@prisma/client";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { mountEngagement } from "../src/modules/engagement/index.js";
import { deliverEngagementNotices } from "../src/modules/engagement/publication.js";

describe.runIf(process.env.RUN_STUDENT_DB_TESTS === "1")("Phase 9 engagement workflows", () => {
  const db = new PrismaClient();
  const app = express();
  const fixture = randomUUID();
  const people = new Map<string, { id: string; name: string; email: string; role: Role; emailVerified: true; twoFactorEnabled: boolean }>(
    ([["student", "STUDENT"], ["peer", "STUDENT"], ["admin", "ADMIN"], ["super", "SUPER_ADMIN"], ["staff", "COUNSELLOR"], ["outsider", "COUNSELLOR"]] as const)
      .map(([name, role]) => [name, { id: randomUUID(), name, email: name + "-" + fixture + "@example.test", role, emailVerified: true, twoFactorEnabled: true }]),
  );
  const authorize: PortalAuthorization = async (req, res, portal) => {
    const actor = people.get(req.get("X-Actor") ?? "");
    if (!actor || !(portal === "admin" ? ["ADMIN", "SUPER_ADMIN"].includes(actor.role) : portal === actor.role.toLowerCase())) { res.sendStatus(403); return; }
    return actor;
  };
  app.use(express.json());
  mountEngagement(app, db, authorize);
  const api = request(app);
  const actor = (name: string) => ({ "X-Actor": name });
  const site = "/api/v1/public";
  const office = "/api/v1/admin/engagement";
  const student = "/api/v1/student/engagement";
  const staff = "/api/v1/counsellor/engagement";
  let studentId: string, peerId: string, assignment: string, communityId: string;
  const publications: string[] = [];
  const resources: string[] = [];

  beforeAll(async () => {
    await db.user.createMany({ data: [...people.values()] });
    const staffProfile = await db.counsellorProfile.create({ data: { userId: people.get("staff")!.id, displayName: "QA counsellor" } });
    studentId = (await db.studentProfile.create({ data: { userId: people.get("student")!.id, firstName: "QA student", examName: "NEET" } })).id;
    peerId = (await db.studentProfile.create({ data: { userId: people.get("peer")!.id, firstName: "QA peer", examName: "JEE" } })).id;
    assignment = (await db.counsellorAssignment.create({ data: { studentId, counsellorId: staffProfile.id } })).id;
  });
  afterAll(async () => {
    await db.engagementPublication.deleteMany({ where: { id: { in: publications } } });
    await db.studentResource.deleteMany({ where: { id: { in: resources } } });
    if (communityId) await db.community.deleteMany({ where: { id: communityId } });
    const ids = [...people.values()].map(person => person.id);
    await db.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it("retires social endpoints while preserving community records", async () => {
    const group = await db.community.create({ data: { name: "QA archived community", slug: "qa-" + fixture,
      description: "Prior discussion", accessLevel: "APPROVAL", category: "Admissions", active: true } });
    communityId = group.id;
    await db.communityMembership.create({ data: { communityId, studentId, state: "ACTIVE" } });
    await api.get(site + "/communities").expect(404);
    await api.get(student + "/communities/" + communityId + "/posts").set(actor("student")).expect(404);
    await api.put(office + "/communities").set(actor("admin")).send({}).expect(404);
    expect(await db.communityMembership.count({ where: { communityId, studentId } })).toBe(1);
  });

  it("isolates private questions and approved attachments to the current assignment", async () => {
    const path = "/conversations/" + assignment;
    const input = { requestKey: randomUUID(), kind: "QUESTION", subject: "QA private question", body: "Please review my options." };
    await api.post(student + path).set(actor("peer")).send(input).expect(404);
    const question = await api.post(student + path).set(actor("student")).send(input).expect(201);
    expect((await api.post(student + path).set(actor("student")).send(input).expect(201)).body.id).toBe(question.body.id);
    await api.get(staff + path).set(actor("outsider")).expect(404);
    const resource = await db.studentResource.create({ data: { title: "QA reviewed guide", category: "QA", summary: "QA resource", sourceUrl: "https://example.test/guide", approvedAt: new Date() } });
    resources.push(resource.id);
    const answer = { kind: "ANSWER", requestKey: randomUUID(), body: "Use this guide.", replyToId: question.body.id, resourceId: resource.id };
    await api.post(staff + path).set(actor("staff")).send(answer).expect(201);
    await api.post(student + "/questions/" + question.body.id + "/resolve").set(actor("student")).expect(204);
    let history = (await api.get(student + path).set(actor("student")).expect(200)).body;
    expect(history.find((item: { kind: string }) => item.kind === "ANSWER").resource.title).toBe(resource.title);
    await db.studentResource.update({ where: { id: resource.id }, data: { approvedAt: null } });
    history = (await api.get(student + path).set(actor("student")).expect(200)).body;
    expect(history.find((item: { kind: string }) => item.kind === "ANSWER").resource).toBeNull();
    await db.counsellorAssignment.update({ where: { id: assignment }, data: { endedAt: new Date() } });
    await api.get(staff + path).set(actor("staff")).expect(404);
    await api.get(student + path).set(actor("student")).expect(404);
  });

  it("keeps legacy approved resources student-only until explicit release and protects bookmarks", async () => {
    const resource = await db.studentResource.create({ data: { title: "QA member guide", category: "QA", summary: "QA resource", sourceUrl: "https://example.test/member", approvedAt: new Date() } });
    resources.push(resource.id);
    const list = () => api.get(site + "/education-resources").expect(200);
    expect((await list()).body.some((item: { id: string }) => item.id === resource.id)).toBe(false);
    await api.put(student + "/bookmarks/" + resource.id).set(actor("student")).send({ save: true }).expect(204);
    expect((await api.get(student + "/bookmarks").set(actor("peer")).expect(200)).body).toEqual([]);
    await api.patch(office + "/resources/" + resource.id + "/access").set(actor("admin")).send({ membersOnly: false }).expect(204);
    expect((await list()).body.some((item: { id: string }) => item.id === resource.id)).toBe(true);
  });

  it("deduplicates targeted notices, respects opt-out, and prevents overbooking", async () => {
    const now = Date.now();
    const instant = (hours: number) => new Date(now + hours * 3600000).toISOString();
    const announcement = { kind: "ANNOUNCEMENT", title: "QA targeted notice", body: "QA announcement", publishAt: instant(-1), target: { exam: "NEET" } };
    await api.post(office + "/publications").set(actor("admin")).send({ ...announcement, target: { communityId } }).expect(422);
    const posted = await api.post(office + "/publications").set(actor("admin")).send(announcement).expect(201);
    publications.push(posted.body.id);
    const later = await api.post(office + "/publications").set(actor("admin")).send({ ...announcement, title: "QA later notice", target: {}, publishAt: instant(1) }).expect(201);
    publications.push(later.body.id);
    await api.put(student + "/preferences").set(actor("peer")).send({ optionalEngagement: false }).expect(204);
    const optional = await api.post(office + "/publications").set(actor("admin")).send({ ...announcement, target: {} }).expect(201);
    publications.push(optional.body.id);
    await Promise.all([deliverEngagementNotices(db), deliverEngagementNotices(db)]);
    expect(await db.studentNotification.count({ where: { engagementPublicationId: { in: publications }, studentId: { in: [studentId, peerId] } } })).toBe(2);
    const peer = await api.get(student + "/publications?kind=ANNOUNCEMENT").set(actor("peer")).expect(200);
    expect(peer.body.some((item: { id: string }) => item.id === posted.body.id || item.id === later.body.id)).toBe(false);
    const event = await api.post(office + "/publications").set(actor("admin")).send({ kind: "EVENT", title: "QA one-seat workshop", body: "QA event",
      publishAt: instant(-1), target: {}, startsAt: instant(3), endsAt: instant(4), closesAt: instant(2), capacity: 1, meetingUrl: "https://example.test/event" }).expect(201);
    publications.push(event.body.id);
    const path = "/events/" + event.body.id;
    const attempts = await Promise.all(["student", "peer"].map(name => api.put(student + path + "/registration").set(actor(name)).send({ register: true })));
    expect(attempts.map(result => result.status).sort()).toEqual([204, 409]);
    const winner = attempts[0].status === 204 ? "student" : "peer";
    const loser = winner === "student" ? "peer" : "student";
    await api.get(student + path + "/join").set(actor(winner)).expect(200);
    await api.get(student + path + "/join").set(actor(loser)).expect(404);
    await api.put(student + path + "/registration").set(actor(winner)).send({ register: false }).expect(204);
    await api.put(student + path + "/registration").set(actor(loser)).send({ register: true }).expect(204);
  });

  it("keeps internal support notes private and restricts sensitive categories", async () => {
    const row = await api.post(student + "/support").set(actor("student")).send({ category: "PRIVACY", subject: "QA privacy request", body: "Please advise on privacy policy." }).expect(201);
    const path = "/support/" + row.body.id;
    await api.get(office + path).set(actor("admin")).expect(404);
    await api.post(office + path + "/replies").set(actor("super")).send({ body: "QA internal note", internal: true }).expect(204);
    await api.post(office + path + "/replies").set(actor("super")).send({ body: "QA visible reply" }).expect(204);
    await api.get(student + path).set(actor("peer")).expect(404);
    const ticket = await api.get(student + path).set(actor("student")).expect(200);
    expect(JSON.stringify(ticket.body)).not.toContain("QA internal note");
    expect(JSON.stringify(ticket.body)).toContain("QA visible reply");
  });
});
