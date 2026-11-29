import { Prisma, type PrismaClient } from "@prisma/client";
import type { Express } from "express";
import { z } from "zod";
import { audit, body, conflict, id, invalid, link, missing, page, profile, time, title, transaction, type PortalRouter } from "./common.js";

const target = z.object({ communityId: id.optional(), exam: z.string().trim().min(1).max(80).optional(),
  admissionYear: z.number().int().min(2000).max(2100).optional(), packageId: id.optional() }).strict();
const info = { title, body, category: title.optional(), sourceUrl: link.optional(), target, publishAt: time, expiresAt: time.optional(), important: z.boolean().default(false) };
const inputSchema = z.discriminatedUnion("kind", [
  z.object({ ...info, kind: z.literal("ANNOUNCEMENT"), timeSensitive: z.boolean().default(false) }).strict(),
  z.object({ ...info, kind: z.literal("EVENT"), startsAt: time, endsAt: time, closesAt: time,
    capacity: z.number().int().min(1).max(10000), venue: title.optional(), meetingUrl: link.optional() }).strict(),
]);
type Audience = { communityId?: string | null; exam?: string | null; admissionYear?: number | null; packageId?: string | null };

function eligible(target: Audience): Prisma.StudentProfileWhereInput {
  const now = new Date();
  return {
    user: { role: "STUDENT", emailVerified: true },
    memberships: target.communityId ? { some: { communityId: target.communityId, state: "ACTIVE", community: { active: true } } } : undefined,
    examName: target.exam ? { equals: target.exam, mode: "insensitive" } : undefined,
    portalDraft: target.admissionYear ? { path: ["admissionYear"], equals: String(target.admissionYear) } : undefined,
    plans: target.packageId ? { some: { planId: target.packageId, packageVersionId: { not: null }, enrolmentStatus: "ACTIVE", startsAt: { lte: now },
      OR: [{ validityEndsAt: null }, { validityEndsAt: { gte: now } }] } } : undefined,
  };
}

const publicationFields = { id: true, kind: true, title: true, body: true, category: true, sourceUrl: true,
  communityId: true, exam: true, packageId: true, admissionYear: true, publishAt: true, expiresAt: true,
  important: true, withdrawnAt: true, startsAt: true, endsAt: true, closesAt: true, capacity: true, venue: true } as const;
const scope = Prisma.sql`
  p."withdrawnAt" IS NULL AND p."publishAt" <= CURRENT_TIMESTAMP
  AND (p."expiresAt" IS NULL OR p."expiresAt" > CURRENT_TIMESTAMP)
  AND (p.exam IS NULL OR lower(s."examName") = lower(p.exam))
  AND (p."admissionYear" IS NULL OR s."portalDraft"->>'admissionYear' = p."admissionYear"::text)
  AND (p."communityId" IS NULL OR EXISTS (
    SELECT 1 FROM "CommunityMembership" m JOIN "Community" c ON c.id = m."communityId"
    WHERE m."communityId" = p."communityId" AND m."studentId" = s.id AND m.state = 'ACTIVE' AND c.active
      AND (c."admissionYear" IS NULL OR s."portalDraft"->>'admissionYear' = c."admissionYear"::text)
      AND (c."requiredPlanId" IS NULL OR EXISTS (
        SELECT 1 FROM "StudentPlan" plan WHERE plan."studentId"=s.id AND plan."planId"=c."requiredPlanId"
          AND plan."packageVersionId" IS NOT NULL AND plan."enrolmentStatus"='ACTIVE'
          AND plan."startsAt"<=CURRENT_TIMESTAMP AND (plan."validityEndsAt" IS NULL OR plan."validityEndsAt">=CURRENT_TIMESTAMP)
      ))
  ))
  AND (p."packageId" IS NULL OR EXISTS (
    SELECT 1 FROM "StudentPlan" plan WHERE plan."studentId" = s.id AND plan."planId" = p."packageId"
      AND plan."packageVersionId" IS NOT NULL AND plan."enrolmentStatus" = 'ACTIVE'
      AND plan."startsAt"<=CURRENT_TIMESTAMP AND (plan."validityEndsAt" IS NULL OR plan."validityEndsAt">=CURRENT_TIMESTAMP)
  ))
`;

export async function visiblePublicationIds(tx: Prisma.TransactionClient, userId: string, noticesOnly = false) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT p.id FROM "EngagementPublication" p CROSS JOIN "StudentProfile" s
    WHERE s."userId" = ${userId} AND ${scope}
      AND (${!noticesOnly} OR (p.kind='ANNOUNCEMENT' AND s."optionalEngagement")
        OR (p.kind='EVENT' AND EXISTS (SELECT 1 FROM "EventRegistration" r
          WHERE r."publicationId"=p.id AND r."studentId"=s.id AND r."cancelledAt" IS NULL)))
  `;
  return rows.map(row => row.id);
}

export function deliverEngagementNotices(db: PrismaClient) {
  return db.$executeRaw`
    INSERT INTO "StudentNotification" ("studentId", "engagementPublicationId", kind)
    SELECT s.id, p.id, CASE WHEN p.kind='EVENT' THEN 'ENGAGEMENT_EVENT_REMINDER' ELSE 'ENGAGEMENT_ANNOUNCEMENT' END
    FROM "EngagementPublication" p CROSS JOIN "StudentProfile" s JOIN "User" u ON u.id=s."userId"
    WHERE u.role='STUDENT' AND u."emailVerified" AND ${scope}
      AND ((p.kind='ANNOUNCEMENT' AND s."optionalEngagement" AND p."publishAt">CURRENT_TIMESTAMP-INTERVAL '90 days')
        OR (p.kind='EVENT' AND p."startsAt">CURRENT_TIMESTAMP AND p."startsAt"<=CURRENT_TIMESTAMP+INTERVAL '1 day'
           AND EXISTS (SELECT 1 FROM "EventRegistration" r WHERE r."publicationId"=p.id AND r."studentId"=s.id AND r."cancelledAt" IS NULL)))
    ORDER BY s.id,p.id
    ON CONFLICT ("studentId","engagementPublicationId") DO NOTHING
  `;
}

export function mountPublications(app: Express, db: PrismaClient, office: PortalRouter, student: PortalRouter) {
  office.router.get("/publications", office.route(async (req, res) => {
    const current = page.parse(req.query.page);
    res.json(await db.engagementPublication.findMany({ select: { ...publicationFields, meetingUrl: true,
      _count: { select: { registration: { where: { cancelledAt: null } } } } },
      orderBy: [{ publishAt: "desc" }, { id: "desc" }], skip: (current - 1) * 25, take: 25 }));
  }));
  office.router.post("/publications/audience", office.route(async (req, res) => {
    const input = target.parse(req.body);
    const where = eligible(input);
    const community = input.communityId ? await db.community.findFirst({ where: { id: input.communityId, active: true } }) : null;
    if (input.communityId && !community) throw missing();
    const count = await db.studentProfile.count({ where: { AND: [where, ...(community ? [eligible({ packageId: community.requiredPlanId,
      admissionYear: community.admissionYear })] : [])] } });
    res.json({ count });
  }));
  office.router.post("/publications", office.route(async (req, res, actor) => {
    const input = inputSchema.parse(req.body);
    if (input.expiresAt && input.expiresAt <= input.publishAt) throw invalid("Expiry must follow publication.");
    if (input.kind === "ANNOUNCEMENT" && input.timeSensitive && !input.sourceUrl) throw invalid("Provide an official HTTPS source for time-sensitive information.");
    if (input.kind === "EVENT" && (!input.venue && !input.meetingUrl || input.startsAt <= new Date() ||
      input.closesAt < input.publishAt || input.closesAt > input.startsAt || input.endsAt <= input.startsAt)) throw invalid("Check the venue and date order.");
    const row = await transaction(db, async tx => {
      if (input.target.communityId && !await tx.community.findFirst({ where: { id: input.target.communityId, active: true } })) throw missing();
      if (input.target.packageId && !await tx.counsellingPlan.findUnique({ where: { id: input.target.packageId } })) throw missing();
      const { target: audience, title, body, kind, category, sourceUrl, publishAt, expiresAt, important } = input;
      const event = input.kind === "EVENT" ? { startsAt: input.startsAt, endsAt: input.endsAt, closesAt: input.closesAt,
        capacity: input.capacity, venue: input.venue, meetingUrl: input.meetingUrl } : {};
      const created = await tx.engagementPublication.create({ data: { ...audience, ...event, title, body, kind, category, sourceUrl, publishAt, expiresAt, important },
        select: { id: true } });
      await audit(tx, actor.id, "PUBLICATION_SCHEDULED", "EngagementPublication", created.id);
      return created;
    });
    res.status(201).json(row);
  }));
  office.router.delete("/publications/:id", office.route(async (req, res, actor) => {
    const key = id.parse(req.params.id);
    await transaction(db, async tx => {
      const updated = await tx.engagementPublication.updateMany({ where: { id: key, withdrawnAt: null }, data: { withdrawnAt: new Date() } });
      if (updated.count) await audit(tx, actor.id, "PUBLICATION_WITHDRAWN", "EngagementPublication", key);
    });
    res.sendStatus(204);
  }));
  student.router.get("/publications", student.route(async (req, res, actor) => {
    const current = page.parse(req.query.page);
    const kind = z.enum(["ANNOUNCEMENT", "EVENT"]).parse(req.query.kind);
    const rows = await db.$transaction(async tx => {
      const allowed = await visiblePublicationIds(tx, actor.id);
      return tx.engagementPublication.findMany({ where: { id: { in: allowed }, kind,
        endsAt: kind === "EVENT" ? { gt: new Date() } : undefined }, select: { ...publicationFields,
        registration: { where: { student: { userId: actor.id }, cancelledAt: null }, select: { studentId: true } },
        _count: { select: { registration: { where: { cancelledAt: null } } } } },
        orderBy: [{ important: "desc" }, { publishAt: "desc" }, { id: "desc" }], skip: (current - 1) * 25, take: 25 });
    }, { isolationLevel: "RepeatableRead" });
    res.json(rows.map(({ registration, _count, ...row }) => ({ ...row, registered: registration.length > 0, booked: _count.registration })));
  }));
  student.router.get("/events/:id/join", student.route(async (req, res, actor) => {
    const key = id.parse(req.params.id);
    const details = await db.$transaction(async tx => {
      if (!(await visiblePublicationIds(tx, actor.id)).includes(key)) throw missing();
      return tx.engagementPublication.findFirst({ where: { id: key, kind: "EVENT", endsAt: { gt: new Date() },
        registration: { some: { student: { userId: actor.id }, cancelledAt: null } } }, select: { venue: true, meetingUrl: true } });
    }, { isolationLevel: "RepeatableRead" });
    if (!details) throw missing();
    res.json(details);
  }));
  student.router.put("/events/:id/registration", student.route(async (req, res, actor) => {
    const key = id.parse(req.params.id);
    const { register } = z.object({ register: z.boolean() }).strict().parse(req.body);
    await transaction(db, async tx => {
      const studentId = (await profile(tx, actor)).id;
      const composite = { publicationId_studentId: { publicationId: key, studentId } };
      if (!register) {
        await tx.eventRegistration.updateMany({ where: { publicationId: key, studentId, cancelledAt: null,
          publication: { startsAt: { gt: new Date() } } }, data: { cancelledAt: new Date() } });
        return;
      }
      if (!(await visiblePublicationIds(tx, actor.id)).includes(key)) throw missing();
      // Serialize capacity changes on one row, including when two new registrations see an empty roster.
      await tx.$queryRaw`SELECT id FROM "EngagementPublication" WHERE id=${key} FOR UPDATE`;
      const event = await tx.engagementPublication.findFirst({ where: { id: key, kind: "EVENT", closesAt: { gt: new Date() } },
        select: { capacity: true, _count: { select: { registration: { where: { cancelledAt: null } } } } } });
      if (!event?.capacity) throw conflict("Registration is closed.");
      const existing = await tx.eventRegistration.findUnique({ where: composite });
      if (existing && !existing.cancelledAt) return;
      if (event._count.registration >= event.capacity) throw conflict("This event is at capacity.");
      await tx.eventRegistration.upsert({ where: composite, update: { cancelledAt: null }, create: { publicationId: key, studentId } });
    });
    res.sendStatus(204);
  }));

  student.router.get("/preferences", student.route(async (_req, res, actor) => {
    const row = await profile(db, actor);
    res.json(await db.studentProfile.findUniqueOrThrow({ where: { id: row.id }, select: { optionalEngagement: true } }));
  }));
  student.router.put("/preferences", student.route(async (req, res, actor) => {
    const input = z.object({ optionalEngagement: z.boolean() }).strict().parse(req.body);
    await db.studentProfile.update({ where: { id: (await profile(db, actor)).id }, data: input });
    res.sendStatus(204);
  }));
  office.router.patch("/resources/:id/access", office.route(async (req, res, actor) => {
    const key = id.parse(req.params.id);
    const input = z.object({ membersOnly: z.boolean() }).strict().parse(req.body);
    await transaction(db, async tx => {
      const updated = await tx.studentResource.updateMany({ where: { id: key }, data: input });
      if (!updated.count) throw missing();
      await audit(tx, actor.id, "RESOURCE_ACCESS_UPDATED", "StudentResource", key);
    });
    res.sendStatus(204);
  }));
  const resourceFields = { id: true, title: true, category: true, summary: true, sourceUrl: true } as const;
  app.get("/api/v1/public/education-resources", async (req, res) => {
    const input = z.object({ q: z.string().trim().max(100).default(""), page }).safeParse(req.query);
    if (!input.success) return void res.sendStatus(422);
    const match = { contains: input.data.q, mode: "insensitive" as const };
    res.json(await db.studentResource.findMany({ where: { approvedAt: { not: null }, membersOnly: false,
      OR: input.data.q ? [{ title: match }, { category: match }, { summary: match }] : undefined }, select: resourceFields,
      skip: (input.data.page - 1) * 20, take: 20, orderBy: [{ title: "asc" }, { id: "asc" }] }));
  });
  app.get("/api/v1/public/education-resources/:id", async (req, res) => {
    const key = id.safeParse(req.params.id);
    if (!key.success) return void res.sendStatus(404);
    const resource = await db.studentResource.findFirst({ where: { id: key.data, approvedAt: { not: null }, membersOnly: false },
      select: { ...resourceFields, approvedAt: true } });
    if (!resource) return void res.sendStatus(404);
    res.json(resource);
  });
  student.router.get("/bookmarks", student.route(async (req, res, actor) => {
    const p = page.parse(req.query.page);
    const rows = await db.resourceBookmark.findMany({ where: { student: { userId: actor.id }, resource: { approvedAt: { not: null } } },
      select: { resource: { select: resourceFields } }, orderBy: [{ createdAt: "desc" }, { resourceId: "asc" }], skip: (p - 1) * 25, take: 25 });
    res.json(rows.map(row => row.resource));
  }));
  student.router.put("/bookmarks/:id", student.route(async (req, res, actor) => {
    const resourceId = id.parse(req.params.id);
    const { save } = z.object({ save: z.boolean() }).strict().parse(req.body);
    await transaction(db, async tx => {
      const studentId = (await profile(tx, actor)).id;
      if (!save) {
        await tx.resourceBookmark.deleteMany({ where: { resourceId, studentId } });
        return;
      }
      if (!await tx.studentResource.findFirst({ where: { id: resourceId, approvedAt: { not: null } } })) throw missing();
      await tx.resourceBookmark.upsert({ where: { resourceId_studentId: { resourceId, studentId } }, update: {}, create: { resourceId, studentId } });
    });
    res.sendStatus(204);
  }));
}
