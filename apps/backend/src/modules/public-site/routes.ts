import { Prisma, type PrismaClient } from "@prisma/client";
import { Router, type Express } from "express";
import { z } from "zod";
import { publishedMediaUrls } from "./media.js";
import type { PortalAuthorization } from "../../authorization.js";

const kinds = z.enum(["home", "about", "our-team", "services", "courses", "admission-guides", "blogs", "admission-updates", "faq", "privacy-policy", "terms-and-conditions", "disclaimer", "colleges"]);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
const identity = z.object({ kind: kinds, slug });
const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => text(max).optional();
const link = z.url({ protocol: /^https$/ }).max(500).refine(value => URL.canParse(value) && !new URL(value).username && !new URL(value).password);
const entry = identity.extend({
  title: text(150).min(2), summary: text(320).min(10), content: text(18000).min(10),
  subtitle: optionalText(140), qualification: optionalText(100), stream: optionalText(100), exam: optionalText(100), route: optionalText(100),
  durationMonths: z.number().int().min(1).max(120).optional(),
  affiliation: optionalText(150), recognition: optionalText(150), annualTuitionPaise: z.number().int().min(1).max(1_000_000_000).optional(),
  courseId: optionalText(100), collegeSlugs: z.array(slug).max(30).optional(),
  source: link.optional(), image: z.string().regex(/^\/public-media\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:webp|jpg|jpeg|png)$/i).max(250).optional(),
  mediaId: z.uuid().optional(), imageAlt: optionalText(160), seoTitle: optionalText(70), seoDescription: optionalText(170), order: z.number().int().min(0).max(10000).default(100),
}).strict().refine(item => !(item.image || item.mediaId) || Boolean(item.imageAlt), "Approved media requires alternative text.");
const listQuery = z.object({
  q: text(100).default(""), page: z.coerce.number().int().min(1).max(10000).default(1),
  stream: optionalText(100), qualification: optionalText(100), exam: optionalText(100), route: optionalText(100),
  duration: z.coerce.number().int().min(1).max(120).optional(),
});
const collegeQuery = z.object({ q: text(100).default(""), page: z.coerce.number().int().min(1).max(10000).default(1),
  type: optionalText(100), state: optionalText(100), course: slug.optional(), recognition: optionalText(100), exam: optionalText(100), route: optionalText(100), maxTuition: z.coerce.number().int().min(1).max(10_000_000).optional(), sort: z.enum(["name", "recent"]).default("name") });
const key = (state: "live" | "draft", kind: string, value: string) => `cms:${state}:${kind}:${value}`;
const published = () => ({ status: "PUBLISHED" as const, publishedAt: { lte: new Date() } });
const collegeFields = { id: true, slug: true, name: true, city: true, state: true, type: true, officialWebsite: true, lastVerifiedAt: true } as const;
const pageSize = 12;
const result = (row: { body: unknown; publishedAt: Date | null; updatedAt: Date }) => {
  const parsed = entry.safeParse(row.body);
  return parsed.success ? { ...parsed.data, publishedAt: row.publishedAt, updatedAt: row.updatedAt } : null;
};

async function withMedia(db: PrismaClient, items: NonNullable<ReturnType<typeof result>>[]) {
  const urls = await publishedMediaUrls(db, [...new Set(items.flatMap(item => item.mediaId ? [item.mediaId] : []))]);
  return items.map(({ mediaId, ...item }) => ({ ...item, image: mediaId ? urls.get(mediaId) : item.image }));
}

export function mountPublicSite(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  const office = Router();
  app.use("/api/v1/admin/content", office);
  office.use(async (req, res, next) => {
    const actor = await authorize(req, res, "admin");
    if (actor) { res.locals.actorId = actor.id; next(); }
  });
  office.get("/", async (_req, res) => {
    const rows = await db.websiteContent.findMany({ where: { OR: [{ key: { startsWith: "cms:draft:" } }, { key: { startsWith: "cms:live:" } }] },
      orderBy: { updatedAt: "desc" }, take: 500, select: { key: true, body: true, publishedAt: true, updatedAt: true, status: true } });
    res.json(rows.map(row => ({ ...row, body: result(row) })));
  });
  office.put("/draft", async (req, res) => {
    const input = entry.safeParse(req.body);
    if (!input.success) return void res.status(422).json({ message: input.error.issues[0]?.message ?? "Check the fields." });
    const { kind, slug: value, title } = input.data;
    if (["home", "about", "faq", "privacy-policy", "terms-and-conditions", "disclaimer"].includes(kind) && value !== kind) {
      return void res.status(422).json({ message: "Use the fixed slug for this page." });
    }
    const draftKey = key("draft", kind, value);
    const data = { title, body: input.data };
    await db.$transaction([
      db.websiteContent.upsert({ where: { key: draftKey }, update: data, create: { ...data, key: draftKey } }),
      db.auditLog.create({ data: { actorId: res.locals.actorId, action: "CMS_DRAFT_SAVED", resourceType: "WebsiteContent", resourceId: draftKey } }),
    ]);
    res.sendStatus(204);
  });
  office.post("/:kind/:slug/:action", async (req, res) => {
    const parsed = identity.extend({ action: z.enum(["publish", "withdraw"]) }).safeParse(req.params);
    if (!parsed.success) return void res.sendStatus(422);
    const { kind, slug: value, action } = parsed.data;
    if (action === "publish" && req.body?.approved !== true) return void res.status(422).json({ message: "Confirm editorial approval before publishing." });
    const liveKey = key("live", kind, value);
    try {
      const message = await db.$transaction(async tx => {
        if (action === "withdraw") {
          await tx.websiteContent.updateMany({ where: { key: liveKey }, data: { status: "ARCHIVED", publishedAt: null } });
        } else {
          const draft = await tx.websiteContent.findUnique({ where: { key: key("draft", kind, value) } });
          const input = entry.safeParse(draft?.body);
          if (!input.success) return "Save a valid draft first.";
          if (kind === "courses" && (!input.data.courseId || !input.data.source || !await tx.crmCourse.findFirst({ where: { id: input.data.courseId, active: true } }))) {
            return "Select an active CRM course and provide a verified source.";
          }
          if (kind === "colleges" && (!input.data.source || !await tx.college.findFirst({ where: { slug: value, lastVerifiedAt: { lte: new Date() } } }))) {
            return "Use a verified college slug and provide a verified source.";
          }
          if (input.data.collegeSlugs?.length) {
            const unique = [...new Set(input.data.collegeSlugs)];
            if (await tx.college.count({ where: { slug: { in: unique }, lastVerifiedAt: { lte: new Date() } } }) !== unique.length) return "Related college slugs must identify verified colleges.";
          }
          if (input.data.mediaId && !(await publishedMediaUrls(tx, [input.data.mediaId])).has(input.data.mediaId)) {
            return "Choose a currently published image.";
          }
          const data = { title: input.data.title, body: input.data, status: "PUBLISHED" as const, publishedAt: new Date() };
          await tx.websiteContent.upsert({ where: { key: liveKey }, update: data, create: { ...data, key: liveKey } });
        }
        await tx.auditLog.create({ data: { actorId: res.locals.actorId, action: action === "publish" ? "CMS_PUBLISHED" : "CMS_WITHDRAWN", resourceType: "WebsiteContent", resourceId: liveKey } });
        return null;
      }, { isolationLevel: "Serializable" });
      if (message) return void res.status(422).json({ message });
      res.sendStatus(204);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) return void res.status(409).json({ message: "Content changed. Reload and try again." });
      throw error;
    }
  });
  office.get("/enquiries", async (_req, res) => {
    const groups = await db.lead.groupBy({ by: ["websiteEntryPoint"], _count: { _all: true },
      where: { source: "WEBSITE", createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } } });
    res.json(groups.map(group => ({ entryPoint: group.websiteEntryPoint, count: group._count._all })));
  });
  office.get("/courses", async (_req, res) => {
    res.json(await db.crmCourse.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true }, take: 250 }));
  });

  app.get("/api/v1/public/content/:kind", async (req, res) => {
    const kind = kinds.safeParse(req.params.kind);
    const query = listQuery.safeParse(req.query);
    if (!kind.success || !query.success) return void res.sendStatus(422);
    const { q, page, duration, ...filters } = query.data;
    const clauses = [
      Prisma.sql`"status" = 'PUBLISHED' AND "publishedAt" <= CURRENT_TIMESTAMP`,
      Prisma.sql`starts_with("key", ${`cms:live:${kind.data}:`})`,
    ];
    if (q) clauses.push(Prisma.sql`strpos(lower(coalesce("title", '') || ' ' || coalesce("body"->>'summary', '')), lower(${q})) > 0`);
    if (duration) clauses.push(Prisma.sql`"body"->>'durationMonths' = ${String(duration)}`);
    for (const [field, value] of Object.entries(filters)) {
      if (value) clauses.push(Prisma.sql`strpos(lower(coalesce("body"->>${field}, '')), lower(${value})) > 0`);
    }
    const where = Prisma.join(clauses, " AND ");
    const [rows, count] = await db.$transaction([
      db.$queryRaw<{ body: unknown; publishedAt: Date | null; updatedAt: Date }[]>`
        SELECT "body", "publishedAt", "updatedAt" FROM "WebsiteContent" WHERE ${where}
        ORDER BY CASE WHEN jsonb_typeof("body"->'order') = 'number' THEN ("body"->>'order')::numeric ELSE 100 END, "title", "key"
        LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
      `,
      db.$queryRaw<{ total: bigint }[]>`SELECT count(*) AS total FROM "WebsiteContent" WHERE ${where}`,
    ]);
    res.set("Cache-Control", "no-store").json({ items: await withMedia(db, rows.map(result).filter(item => item !== null)), total: Number(count[0]?.total ?? 0), page });
  });
  app.get("/api/v1/public/content/:kind/:slug", async (req, res) => {
    const parsed = identity.safeParse(req.params);
    if (!parsed.success) return void res.sendStatus(404);
    const row = await db.websiteContent.findFirst({ where: { ...published(), key: key("live", parsed.data.kind, parsed.data.slug) } });
    const value = row && result(row);
    if (!value) return void res.sendStatus(404);
    const colleges = value.collegeSlugs?.length ? await db.college.findMany({ where: { slug: { in: value.collegeSlugs }, lastVerifiedAt: { lte: new Date() } },
      select: collegeFields, orderBy: { name: "asc" } }) : [];
    res.set("Cache-Control", "no-store").json({ ...(await withMedia(db, [value]))[0], colleges });
  });
  app.get("/api/v1/public/colleges", async (req, res) => {
    const parsed = collegeQuery.safeParse(req.query);
    if (!parsed.success) return void res.sendStatus(422);
    const { q, page, state, type, course, sort, recognition, exam, route, maxTuition } = parsed.data;
    const courseRow = course ? await db.websiteContent.findFirst({ where: { ...published(), key: key("live", "courses", course) } }) : null;
    const courseData = courseRow && result(courseRow);
    const clauses = [Prisma.sql`college."lastVerifiedAt" <= CURRENT_TIMESTAMP`];
    if (q) clauses.push(Prisma.sql`strpos(lower(concat_ws(' ', college.name, college.city, college.state)), lower(${q})) > 0`);
    if (state) clauses.push(Prisma.sql`strpos(lower(college.state), lower(${state})) > 0`);
    if (type) clauses.push(Prisma.sql`strpos(lower(college.type), lower(${type})) > 0`);
    if (course) {
      const slugs = courseData?.collegeSlugs ?? [];
      clauses.push(slugs.length ? Prisma.sql`college.slug IN (${Prisma.join(slugs)})` : Prisma.sql`FALSE`);
    }
    for (const [field, value] of Object.entries({ recognition, exam, route })) {
      if (value) clauses.push(Prisma.sql`strpos(lower(coalesce(fact.body->>${field}, '')), lower(${value})) > 0`);
    }
    if (maxTuition) clauses.push(Prisma.sql`CASE WHEN jsonb_typeof(fact.body->'annualTuitionPaise') = 'number'
      THEN (fact.body->>'annualTuitionPaise')::numeric <= ${maxTuition * 100} ELSE FALSE END`);
    const search = Prisma.sql`FROM "College" college LEFT JOIN "WebsiteContent" fact
      ON fact.key = concat('cms:live:colleges:', college.slug) AND fact.status = 'PUBLISHED' AND fact."publishedAt" <= CURRENT_TIMESTAMP
      WHERE ${Prisma.join(clauses, " AND ")}`;
    const ordering = sort === "recent" ? Prisma.sql`college."lastVerifiedAt" DESC, college.slug` : Prisma.sql`college.name, college.slug`;
    const [rows, count] = await db.$transaction([
      db.$queryRaw<(Prisma.CollegeGetPayload<{ select: typeof collegeFields }> & { facts: unknown })[]>`
        SELECT college.id, college.slug, college.name, college.city, college.state, college.type, college."officialWebsite", college."lastVerifiedAt", fact.body as facts
        ${search} ORDER BY ${ordering} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
      `,
      db.$queryRaw<{ total: bigint }[]>`SELECT count(*) AS total ${search}`,
    ]);
    res.json({ items: rows.map(({ facts, ...college }) => {
      const value = entry.safeParse(facts);
      const metadata = value.success ? { recognition: value.data.recognition, annualTuitionPaise: value.data.annualTuitionPaise } : {};
      return { ...college, ...metadata };
    }), total: Number(count[0]?.total ?? 0), page });
  });
  app.get("/api/v1/public/colleges/:slug", async (req, res) => {
    const parsed = slug.safeParse(req.params.slug);
    if (!parsed.success) return void res.sendStatus(404);
    const [college, detail, related] = await Promise.all([
      db.college.findFirst({ where: { slug: parsed.data, lastVerifiedAt: { lte: new Date() } }, select: collegeFields }),
      db.websiteContent.findFirst({ where: { ...published(), key: key("live", "colleges", parsed.data) } }),
      db.websiteContent.findMany({ where: { ...published(), key: { startsWith: "cms:live:courses:" }, body: { path: ["collegeSlugs"], array_contains: [parsed.data] } },
        select: { body: true, updatedAt: true, publishedAt: true }, take: 30 }),
    ]);
    if (!college) return void res.sendStatus(404);
    const detailValue = detail && result(detail);
    res.set("Cache-Control", "no-store").json({ ...college, detail: detailValue ? (await withMedia(db, [detailValue]))[0] : null, courses: related.map(result).filter(item => item !== null).map(({ title, slug }) => ({ title, slug })) });
  });
  app.get("/api/v1/public/sitemap", async (_req, res) => {
    const [pages, colleges] = await Promise.all([
      db.websiteContent.findMany({ where: { ...published(), key: { startsWith: "cms:live:" } }, select: { body: true, updatedAt: true, publishedAt: true }, take: 2000 }),
      db.college.findMany({ where: { lastVerifiedAt: { lte: new Date() } }, select: { slug: true, updatedAt: true }, take: 3000 }),
    ]);
    res.json({ pages: pages.map(result).filter(item => item !== null).map(({ kind, slug, publishedAt }) => ({ kind, slug, publishedAt })), colleges });
  });
}
