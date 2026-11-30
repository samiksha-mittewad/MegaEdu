import crypto from "node:crypto";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import { Prisma, PrismaClient } from "@prisma/client";
import { toNodeHandler } from "better-auth/node";
import { makeAuth } from "./portal-auth.js";
import { mountStudentRecords } from "./student-records.js";
import { makePortalAuthorization } from "./authorization.js";
import { mountCrm } from "./modules/crm/routes.js";
import { mountStudentPortal } from "./modules/student/routes.js";
import { mountStudentServices } from "./modules/student/student-services.js";
import { mountNeet } from "./modules/neet/routes.js";
import { mountPublicSite } from "./modules/public-site/routes.js";
import { managedAchievements, mountWebsiteMedia } from "./modules/public-site/media.js";
import { mountCommercial } from "./modules/commercial/routes.js";
import { mountEngagement } from "./modules/engagement/index.js";
import { mountAnalytics } from "./modules/analytics/routes.js";
import { mountCounsellorWorkspace } from "./modules/counsellor/routes.js";
export const db = new PrismaClient();
const studentAuth = makeAuth(db, false);
const staffAuth = makeAuth(db, true);
const authorize = makePortalAuthorization(db, studentAuth, staffAuth);
export const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL ?? "http://localhost:3000", credentials:true }));
app.use(pinoHttp({
  redact: ["req.url", "req.query", "req.params", "req.headers", "res.headers"],
  genReqId: (req: IncomingMessage, res: ServerResponse) => {
    const supplied = req.headers["x-request-id"];
    const id = typeof supplied === "string" && /^[a-zA-Z0-9._-]{1,80}$/.test(supplied)
      ? supplied
      : crypto.randomUUID();
    res.setHeader("x-request-id", id);
    return id;
  },
}));
app.all("/api/auth/student/*splat", toNodeHandler(studentAuth));
app.all("/api/auth/staff/*splat", toNodeHandler(staffAuth));
mountNeet(app, db, authorize);
app.use(express.json({limit:"1mb"}));
mountStudentRecords(app, db, authorize);
mountCrm(app, db, authorize);
mountCounsellorWorkspace(app, db, authorize);
mountStudentPortal(app, db, authorize);
mountStudentServices(app, db, authorize);
mountWebsiteMedia(app, db, authorize);
mountCommercial(app, db, authorize);
mountEngagement(app, db, authorize);
mountAnalytics(app, db, authorize);
app.get("/health",(_req,res)=>res.json({success:true,data:{status:"ok",timestamp:new Date().toISOString()}}));
app.get("/ready", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await db.$queryRaw`SELECT 1`;
    res.json({ success: true, data: { status: "ready" } });
  } catch {
    res.status(503).json({
      success: false,
      error: { code: "DATABASE_UNAVAILABLE", message: "The database is unavailable." },
    });
  }
});
const enquirySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email().max(254),
  phone: z.string().regex(/^[+0-9 ()-]{8,20}$/).refine(value => value.replace(/\D/g, "").length >= 8),
  exam: z.enum(["NEET", "JEE", "MHT_CET", "OTHER"]), message: z.string().trim().max(1000).optional(),
  website: z.object({ entryPoint: z.enum(["home", "contact", "appointments"]), consent: z.literal(true),
    requestId: z.uuid(), company: z.literal("").optional() }).strict().optional(),
}).strict();
app.post("/api/v1/enquiries", async (req, res) => {
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) return void res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Check your contact details." } });
  const { name, email, phone, exam, message, website } = parsed.data;
  const data = { name, email: email.toLowerCase(), phone, exam, message: message || null, source: "WEBSITE" };
  if (website && req.get("Origin") !== (process.env.FRONTEND_URL ?? "http://localhost:3000")) return void res.sendStatus(403);
  if (!website) {
    const lead = await db.lead.create({ data, select: { id: true } });
    res.status(201).json({ success: true, data: { reference: lead.id } });
    return;
  }
  try {
    const result = await db.$transaction(async tx => {
      const duplicate = await tx.lead.findUnique({ where: { websiteRequestId: website.requestId },
        select: { id: true, email: true, phone: true, websiteEntryPoint: true } });
      if (duplicate) return duplicate.email === data.email && duplicate.phone === phone && duplicate.websiteEntryPoint === website.entryPoint ? duplicate : "conflict";
      const recent = await tx.lead.count({ where: { email: data.email, source: "WEBSITE", createdAt: { gte: new Date(Date.now() - 15 * 60_000) } } });
      if (recent >= 4) return "limited";
      return tx.lead.create({ data: { ...data, websiteEntryPoint: website.entryPoint, websiteConsentAt: new Date(), websiteRequestId: website.requestId }, select: { id: true } });
    }, { isolationLevel: "Serializable" });
    if (result === "limited") return void res.set("Retry-After", "900").sendStatus(429);
    if (result === "conflict") return void res.sendStatus(409);
    res.status(201).json({ success: true, data: { reference: result.id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) return void res.sendStatus(409);
    throw error;
  }
});
app.get("/api/v1/results", async (_req, res) => {
  const data = await db.successStory.findMany({
    where: { status: "PUBLISHED", verifiedAt: { lte: new Date() }, consentReference: { not: null } },
    select: { id: true, displayName: true, result: true, college: true, course: true, year: true, photoPath: true },
    orderBy: { year: "desc" }, take: 100,
  });
  res.set("Cache-Control", "no-store").json({ success: true, data: [...await managedAchievements(db), ...data] });
});
const publicContent = z.object({
  brandName: z.string().trim().min(2).max(100).optional(),
  businessName: z.string().trim().min(2).max(160).optional(),
  businessDescription: z.string().trim().min(10).max(800).optional(),
  address: z.string().trim().min(5).max(300).optional(),
  openingHours: z.string().trim().min(2).max(150).optional(),
  phone: z.string().regex(/^\+[1-9]\d{8,14}$/).optional(),
  email: z.email().optional(),
  whatsapp: z.string().regex(/^[1-9]\d{8,14}$/).optional(),
  social: z.array(z.object({ label: z.string().trim().min(1).max(40), url: z.url({ protocol: /^https$/ }) })).max(8).optional(),
  testimonials: z.array(z.object({ name: z.string().trim().min(1).max(100), quote: z.string().trim().min(1).max(800) })).max(12).optional(),
});
app.get("/api/v1/public/site", async (_req, res) => {
  const [content, colleges, outcomes] = await Promise.all([
    db.websiteContent.findFirst({ where: { key: "public-site", status: "PUBLISHED", publishedAt: { lte: new Date() } } }),
    db.college.findMany({ where: { lastVerifiedAt: { lte: new Date() } }, orderBy: { name: "asc" }, take: 100, select: { id: true, name: true, city: true, state: true, type: true } }),
    db.successStory.count({ where: { status: "PUBLISHED", verifiedAt: { lte: new Date() }, consentReference: { not: null } } }),
  ]);
  res.json({ content: publicContent.safeParse(content?.body).data ?? {}, colleges, outcomes });
});
app.get("/api/v1/admin/content/business", async (req, res) => {
  if (!await authorize(req, res, "admin")) return;
  const rows = await db.websiteContent.findMany({ where: { key: { in: ["public-site:draft", "public-site"] } } });
  res.json(publicContent.safeParse(rows.find(row => row.key === "public-site:draft")?.body ?? rows.find(row => row.key === "public-site")?.body).data ?? {});
});
app.put("/api/v1/admin/content/business", async (req, res) => {
  const actor = await authorize(req, res, "admin");
  if (!actor) return;
  const parsed = publicContent.strict().safeParse(req.body);
  if (!parsed.success) return void res.sendStatus(422);
  await db.$transaction([
    db.websiteContent.upsert({ where: { key: "public-site:draft" }, update: { body: parsed.data }, create: { key: "public-site:draft", body: parsed.data } }),
    db.auditLog.create({ data: { actorId: actor.id, action: "CMS_BUSINESS_DRAFT_SAVED", resourceType: "WebsiteContent", resourceId: "public-site:draft" } }),
  ]);
  res.sendStatus(204);
});
app.post("/api/v1/admin/content/business/:action", async (req, res) => {
  const actor = await authorize(req, res, "admin");
  if (!actor) return;
  if (actor.role !== "SUPER_ADMIN") return void res.sendStatus(403);
  if (!["publish", "unpublish"].includes(req.params.action) || req.body?.approved !== true) return void res.sendStatus(422);
  const publishing = req.params.action === "publish";
  const outcome = await db.$transaction(async tx => {
    if (publishing) {
      const draft = await tx.websiteContent.findUnique({ where: { key: "public-site:draft" } });
      const parsed = publicContent.strict().safeParse(draft?.body);
      if (!parsed.success) return 422;
      const data = { body: parsed.data, status: "PUBLISHED" as const, publishedAt: new Date() };
      await tx.websiteContent.upsert({ where: { key: "public-site" }, create: { key: "public-site", ...data }, update: data });
    } else {
      await tx.websiteContent.updateMany({ where: { key: "public-site" }, data: { status: "ARCHIVED", publishedAt: null } });
    }
    await tx.auditLog.create({ data: { actorId: actor.id, action: publishing ? "CMS_BUSINESS_PUBLISHED" : "CMS_BUSINESS_UNPUBLISHED", resourceType: "WebsiteContent", resourceId: "public-site" } });
    return 204;
  });
  res.sendStatus(outcome);
});
mountPublicSite(app, db, authorize);
app.put("/api/v1/admin/site", async (req, res) => {
  const actor = await authorize(req, res, "admin");
  if (!actor) return;
  const body = publicContent.pick({ email: true, whatsapp: true, social: true, testimonials: true }).strict().safeParse(req.body);
  if (!body.success) return void res.sendStatus(422);
  const existing = await db.websiteContent.findUnique({ where: { key: "public-site" } });
  const business = publicContent.pick({ brandName: true, businessName: true, businessDescription: true, address: true, openingHours: true, phone: true }).safeParse(existing?.status === "PUBLISHED" ? existing.body : {}).data;
  const data = { body: { ...business, ...body.data }, status: "PUBLISHED" as const, publishedAt: new Date() };
  await db.$transaction([
    db.websiteContent.upsert({ where: { key: "public-site" }, create: { key: "public-site", ...data }, update: data }),
    db.auditLog.create({ data: { actorId: actor.id, action: "PUBLISH", resourceType: "WebsiteContent", resourceId: "public-site" } }),
  ]);
  res.sendStatus(204);
});
app.get("/api/v1/portal/:portal", async (req, res) => {
  const portal = req.params.portal;
  if (portal !== "student" && portal !== "admin" && portal !== "counsellor") {
    res.sendStatus(404);
    return;
  }
  const user = await authorize(req, res, portal);
  if (!user) return;
  const metrics = portal === "admin" ? {
    "Total leads": await db.lead.count(),
    "Registered students": await db.user.count({ where: { role: "STUDENT" } }),
    "New enquiries": await db.lead.count({ where: { status: "NEW" } }),
    "Converted enquiries": await db.lead.count({ where: { status: "CONVERTED" } }),
    "Upcoming meetings": await db.meeting.count({ where: { startsAt: { gte: new Date() }, status: "SCHEDULED" } }),
    "Documents awaiting review": await db.studentDocument.count({ where: { status: { in: ["UPLOADED", "UNDER_REVIEW"] } } }),
    "Active communities": await db.community.count({ where: { active: true } }),
  } : {};
  const assigned = portal === "counsellor" ? await db.counsellorAssignment.findMany({
    where: { counsellor: { userId: user.id }, endedAt: null },
    select: { id: true, student: { select: { firstName: true, lastName: true, profileCompletion: true } } },
    orderBy: { assignedAt: "desc" },
    take: 100,
  }) : [];
  const profile = portal === "student" ? await db.studentProfile.findUnique({
    where: { userId: user.id },
    select: { profileCompletion: true, assignments: {
      where: { endedAt: null }, orderBy: { assignedAt: "desc" }, take: 1,
      select: { counsellor: { select: { displayName: true } } },
    } },
  }) : null;
  const enquiries = portal === "admin" ? await db.lead.findMany({
    select: { id: true, name: true, exam: true, status: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  }) : [];
  res.json({ name: user.name, email: user.email, role: user.role, metrics, assigned, profile, enquiries });
});
app.use((_req,res)=>res.status(404).json({success:false,error:{code:"NOT_FOUND",message:"The requested resource was not found."}}));
const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.status === 400 || error.status === 413 || error.status === 415) {
    const messages = {
      400: { code: "INVALID_BODY", message: "The request body is invalid." },
      413: { code: "PAYLOAD_TOO_LARGE", message: "The request exceeds the allowed size." },
      415: { code: "UNSUPPORTED_MEDIA_TYPE", message: "The request encoding or media type is unsupported." },
    } as const;
    const status = error.status as keyof typeof messages;
    res.status(status).json({ success: false, error: messages[status] });
    return;
  }
  req.log.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "unhandled request error");
  res.status(500).json({ success: false, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } });
};
app.use(errorHandler);
