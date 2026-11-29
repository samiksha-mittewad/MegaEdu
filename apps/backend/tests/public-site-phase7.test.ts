import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { mountPublicSite } from "../src/modules/public-site/routes.js";

describe.runIf(process.env.RUN_STUDENT_DB_TESTS === "1")("Phase 7 public site", () => {
  const db = new PrismaClient();
  const app = express();
  const identity = randomUUID();
  const slug = "qa-" + identity;
  const email = slug + "@example.test";
  const origin = process.env.FRONTEND_URL ?? "http://localhost:3000";
  const office = "/api/v1/admin/content";
  const publicSite = "/api/v1/public";
  const admin = { "X-Actor": identity };
  const authorize: PortalAuthorization = async (req, res) => {
    if (req.get("X-Actor") !== identity) { res.sendStatus(403); return; }
    return { id: identity, email, name: "QA admin", role: "ADMIN", emailVerified: true, twoFactorEnabled: true };
  };
  app.use(express.json());
  mountPublicSite(app, db, authorize);
  const api = request(app);
  const draft = { kind: "services", slug, title: "Temporary QA service", summary: "Approved summary for integration tests.", content: "Temporary QA body for integration tests." };
  let courseId: string;

  beforeAll(async () => {
    process.env.SESSION_SECRET ??= "student-qa-session-secret-for-phase7-only";
    process.env.STAFF_AUTH_SECRET ??= "staff-qa-session-secret-for-phase7-only";
    await db.user.create({ data: { id: identity, name: "QA admin", email, role: "ADMIN" } });
    await db.college.create({ data: { slug, name: "QA verified college", type: "Private", city: "Akola", state: "Maharashtra", lastVerifiedAt: new Date() } });
    await db.college.create({ data: { slug: slug + "-internal", name: "QA unverified college", type: "Private", city: "Akola", state: "Maharashtra" } });
    courseId = (await db.crmCourse.create({ data: { name: "QA course " + identity } })).id;
  });
  afterAll(async () => {
    await db.lead.deleteMany({ where: { email } });
    await db.websiteContent.deleteMany({ where: { key: { startsWith: "cms:", endsWith: ":" + slug } } });
    await db.auditLog.deleteMany({ where: { actorId: identity } });
    await db.user.deleteMany({ where: { id: identity } });
    await db.college.deleteMany({ where: { slug: { in: [slug, slug + "-internal"] } } });
    if (courseId) await db.crmCourse.deleteMany({ where: { id: courseId } });
    await db.$disconnect();
  });

  it("protects drafts, retains the live snapshot after edits and removes withdrawn pages", async () => {
    await api.put(office + "/draft").send(draft).expect(403);
    await api.put(office + "/draft").set(admin).send({ ...draft, image: "/private-documents/test.pdf", imageAlt: "Private" }).expect(422);
    await api.put(office + "/draft").set(admin).send(draft).expect(204);
    await api.get(publicSite + "/content/services/" + slug).expect(404);
    await api.post(office + "/services/" + slug + "/publish").set(admin).send({ approved: false }).expect(422);
    await api.post(office + "/services/" + slug + "/publish").set(admin).send({ approved: true }).expect(204);
    await api.put(office + "/draft").set(admin).send({ ...draft, title: "Unpublished draft edits" }).expect(204);
    expect((await api.get(publicSite + "/content/services/" + slug).expect(200)).body.title).toBe(draft.title);
    const search = await api.get(publicSite + "/content/services").query({ q: draft.title }).expect(200);
    expect(search.body.items.some((item: { slug: string }) => item.slug === slug)).toBe(true);
    await api.post(office + "/services/" + slug + "/withdraw").set(admin).send({}).expect(204);
    await api.get(publicSite + "/content/services/" + slug).expect(404);
  });

  it("validates canonical course and college records and filters only verified fees", async () => {
    const source = "https://example.test/official";
    const course = { ...draft, kind: "courses", source, courseId, stream: "QA medicine", durationMonths: 36, collegeSlugs: [slug] };
    await api.put(office + "/draft").set(admin).send(course).expect(204);
    await api.post(office + "/courses/" + slug + "/publish").set(admin).send({ approved: true }).expect(204);
    const courses = await api.get(publicSite + "/content/courses").query({ stream: "QA medicine", duration: 36 }).expect(200);
    expect(courses.body.items.some((item: { slug: string }) => item.slug === slug)).toBe(true);
    await api.put(office + "/draft").set(admin).send({ ...draft, kind: "colleges", source, annualTuitionPaise: 5000000, recognition: "QA recognized" }).expect(204);
    await api.post(office + "/colleges/" + slug + "/publish").set(admin).send({ approved: true }).expect(204);
    await api.get(publicSite + "/colleges/" + slug + "-internal").expect(404);
    const results = await api.get(publicSite + "/colleges").query({ course: slug, maxTuition: 60000, recognition: "QA recognized" }).expect(200);
    expect(results.body.items.map((item: { slug: string }) => item.slug)).toEqual([slug]);
    expect((await api.get(publicSite + "/colleges").query({ course: slug, maxTuition: 40000 }).expect(200)).body.total).toBe(0);
    const college = await api.get(publicSite + "/colleges/" + slug).expect(200);
    expect(college.body.courses[0].slug).toBe(slug);
    const sitemap = await api.get(publicSite + "/sitemap").expect(200);
    expect(sitemap.body.pages.some((page: { kind: string; slug: string }) => page.kind === "courses" && page.slug === slug)).toBe(true);
  });

  it("persists consent and attribution and reuses the reference for a retried request", async () => {
    const { app: realApp } = await import("../src/app.js");
    const api = request(realApp);
    const requestId = randomUUID();
    const input = { name: "QA Site Enquiry", email, phone: "9000000890", exam: "NEET", website: { entryPoint: "appointments", consent: true, requestId } };
    await api.post("/api/v1/enquiries").set("Origin", origin).send({ ...input, website: { ...input.website, consent: false } }).expect(422);
    await api.post("/api/v1/enquiries").set("Origin", "https://example.test").send(input).expect(403);
    const created = await api.post("/api/v1/enquiries").set("Origin", origin).send(input).expect(201);
    const retry = await api.post("/api/v1/enquiries").set("Origin", origin).send(input).expect(201);
    expect(retry.body.data.reference).toBe(created.body.data.reference);
    const row = await db.lead.findUniqueOrThrow({ where: { websiteRequestId: requestId } });
    expect(row.websiteEntryPoint).toBe("appointments");
    expect(row.websiteConsentAt).toBeInstanceOf(Date);
  });
});
