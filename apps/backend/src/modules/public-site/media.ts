import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import { raw, Router, type Express, type Response } from "express";
import sharp, { type OutputInfo } from "sharp";
import { z } from "zod";
import type { PortalAuthorization } from "../../authorization.js";

const phases = z.enum(["DRAFT", "PENDING", "APPROVED", "PUBLISHED", "UNPUBLISHED", "ARCHIVED"]);
const uuid = z.uuid();
const text = (limit: number) => z.string().trim().max(limit);
const categories = z.enum(["Branding", "Leadership", "Office", "Student achievement", "Felicitation", "Brochure", "Announcement"]);
const consent = z.strictObject({
  evidence: text(180).min(1), date: z.iso.date(), usage: z.literal("WEBSITE"),
  person: z.enum(["NONE", "ADULT", "MINOR_OR_UNKNOWN"]), guardian: z.boolean(),
}).refine(value => value.person !== "MINOR_OR_UNKNOWN" || value.guardian);
const mediaFields = z.strictObject({ caption: text(160).min(2), category: categories });
const storyFields = z.strictObject({ displayName: text(120), college: text(160), course: text(100), description: text(600),
  year: z.number().int().min(1900).max(2100).nullable(), mediaId: uuid.nullable() });
const lifecycle = z.object({
  phase: phases, consent: consent.nullable(), withdrawnAt: z.iso.datetime().nullable(),
  reviewer: z.string().optional(), approvedAt: z.iso.datetime().optional(), publishedAt: z.iso.datetime().optional(),
  verified: z.boolean(), token: uuid.optional(),
});
const mediaSchema = mediaFields.extend({ ...lifecycle.shape, width: z.number().int(), height: z.number().int() });
const storySchema = storyFields.extend(lifecycle.shape);
type Media = z.infer<typeof mediaSchema>;
type Story = z.infer<typeof storySchema>;
type Item = Media | Story;
type Kind = "media" | "achievement";
const initial = { phase: "DRAFT", consent: null, withdrawnAt: null, verified: false } as const;
const prefix = (kind: Kind) => `cms-private:${kind}:`;
const itemKey = (kind: Kind, id: string) => prefix(kind) + id;
const publicUrl = (id: string, token: string) => `/api/v1/public/media/${id}/${token}.webp`;
const currentConsent = (value: Item) => value.consent && !value.withdrawnAt;

function decode(kind: Kind, body: unknown): Item | undefined {
  return (kind === "media" ? mediaSchema : storySchema).safeParse(body).data;
}

async function save(tx: Prisma.TransactionClient, kind: Kind, id: string, item: Item) {
  const key = itemKey(kind, id);
  const data = { body: item, status: item.phase === "PUBLISHED" ? "PUBLISHED" as const : "DRAFT" as const,
    publishedAt: item.phase === "PUBLISHED" && item.publishedAt ? new Date(item.publishedAt) : null };
  await tx.websiteContent.upsert({ where: { key }, create: { key, ...data }, update: data });
}

export async function importAchievementDrafts(db: PrismaClient, entries: unknown[]) {
  if (entries.length > 100) throw new Error("Import limit exceeded.");
  const validated = z.array(storyFields).parse(entries);
  const items = validated.map(entry => {
    const hash = createHash("sha256").update(JSON.stringify([entry.displayName.toLowerCase(), entry.college.toLowerCase()])).digest("hex");
    const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    return { key: itemKey("achievement", id), body: { ...initial, ...entry } };
  });
  return db.websiteContent.createMany({ data: items, skipDuplicates: true });
}

export async function publishedMediaUrls(db: Prisma.TransactionClient, ids: string[]) {
  const byId = new Map<string, string>();
  if (!ids.length) return byId;
  const rows = await db.websiteContent.findMany({ where: { key: { in: ids.map(id => itemKey("media", id)) }, status: "PUBLISHED" } });
  for (const row of rows) {
    const media = mediaSchema.safeParse(row.body).data;
    const id = row.key.slice(prefix("media").length);
    if (media?.phase === "PUBLISHED" && currentConsent(media) && media.token) byId.set(id, publicUrl(id, media.token));
  }
  return byId;
}

export async function managedAchievements(db: PrismaClient) {
  const rows = await db.websiteContent.findMany({ where: { key: { startsWith: prefix("achievement") }, status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" }, take: 100 });
  const stories = rows.flatMap(row => {
    const story = storySchema.safeParse(row.body).data;
    return story?.phase === "PUBLISHED" && story.verified && currentConsent(story) ? [{ id: row.key.slice(prefix("achievement").length), story }] : [];
  });
  const ids = [...new Set(stories.flatMap(({ story }) => story.mediaId ? [story.mediaId] : []))];
  const images = await publishedMediaUrls(db, ids);
  return stories.map(({ id, story }) => ({
    id, displayName: story.displayName, college: story.college, course: story.course,
    year: story.year, result: story.description, photoPath: story.mediaId ? images.get(story.mediaId) ?? null : null,
  }));
}

export function mountWebsiteMedia(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  const storage = resolve(process.env.WEBSITE_MEDIA_DIR ?? ".private-media");
  const office = Router();
  app.use("/api/v1/admin/content/library", office);
  office.use(async (req, res, next) => {
    const actor = await authorize(req, res, "admin");
    if (actor) { res.locals.actor = actor; next(); }
  });
  const path = (id: string, part: "original" | "webp") => join(storage, id + "." + part);
  const noStore = (res: Response) => res.set({ "Cache-Control": "no-store, max-age=0", "CDN-Cache-Control": "no-store" });

  office.get("/published", async (_req, res) => {
    const rows = await db.websiteContent.findMany({ where: { key: { startsWith: prefix("media") }, status: "PUBLISHED" }, take: 500 });
    res.json(rows.flatMap(row => {
      const media = mediaSchema.safeParse(row.body).data;
      return media?.phase === "PUBLISHED" && currentConsent(media) && media.token
        ? [{ id: row.key.slice(prefix("media").length), name: media.caption }] : [];
    }));
  });

  office.get("/", async (_req, res) => {
    const rows = await db.websiteContent.findMany({ where: { OR: [{ key: { startsWith: prefix("media") } }, { key: { startsWith: prefix("achievement") } }] },
      orderBy: { updatedAt: "desc" }, take: 500, select: { key: true, body: true } });
    res.json({ owner: res.locals.actor.role === "SUPER_ADMIN", items: rows.flatMap(row => {
      const kind = row.key.startsWith(prefix("media")) ? "media" : "achievement";
      const item = decode(kind, row.body);
      return item ? [{ id: row.key.slice(prefix(kind).length), kind, ...item }] : [];
    }) });
  });

  let decoding = 0;
  office.post("/media/upload", raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "8mb", inflate: false }), async (req, res) => {
    const mime = req.get("Content-Type")?.split(";")[0];
    const input = mediaFields.safeParse(req.query);
    if (!input.success || !Buffer.isBuffer(req.body)) return void res.sendStatus(422);
    const bytes: Buffer = req.body;
    const expected = mime === "image/jpeg" && bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ? "jpeg"
      : mime === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "png"
      : mime === "image/webp" && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" ? "webp" : null;
    if (!expected) return void res.sendStatus(415);
    if (decoding >= 2) return void res.sendStatus(429);
    decoding++;
    let processed: Buffer;
    let output: OutputInfo;
    try {
      const image = sharp(bytes, { limitInputPixels: 16_000_000, failOn: "warning" });
      const info = await image.metadata();
      if (info.format !== expected || (info.pages ?? 1) > 1) return void res.sendStatus(415);
      const { data, info: result } = await image.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 83 }).timeout({ seconds: 8 }).toBuffer({ resolveWithObject: true });
      processed = data;
      output = result;
    } catch { return void res.sendStatus(422); }
    finally { decoding--; }

    const id = randomUUID();
    try {
      await mkdir(storage, { recursive: true, mode: 0o700 });
      await writeFile(path(id, "original"), bytes, { flag: "wx", mode: 0o600 });
      await writeFile(path(id, "webp"), processed, { flag: "wx", mode: 0o600 });
      await db.$transaction(async tx => {
        await save(tx, "media", id, { ...initial, ...input.data, width: output.width, height: output.height });
        await tx.auditLog.create({ data: { actorId: res.locals.actor.id, action: "CMS_MEDIA_UPLOADED", resourceType: "WebsiteMedia", resourceId: id } });
      });
    } catch (error) {
      await Promise.allSettled([unlink(path(id, "original")), unlink(path(id, "webp"))]);
      throw error;
    }
    res.status(201).json({ id });
  });

  office.get("/media/:id/preview", async (req, res) => {
    const id = uuid.safeParse(req.params.id).data;
    if (!id || !await db.websiteContent.findUnique({ where: { key: itemKey("media", id) }, select: { id: true } })) return void res.sendStatus(404);
    noStore(res);
    const image = await readFile(path(id, "webp")).catch(() => null);
    if (!image) return void res.sendStatus(404);
    res.type("webp").send(image);
  });

  office.post("/achievement", async (req, res) => {
    const fields = storyFields.safeParse(req.body);
    if (!fields.success) return void res.sendStatus(422);
    const id = randomUUID();
    await db.$transaction(async tx => {
      await save(tx, "achievement", id, { ...initial, ...fields.data });
      await tx.auditLog.create({ data: { actorId: res.locals.actor.id, action: "CMS_ACHIEVEMENT_DRAFT_CREATED", resourceType: "WebsiteAchievement", resourceId: id } });
    });
    res.status(201).json({ id });
  });

  office.post("/:kind/:id/:action", async (req, res) => {
    const parsed = z.object({ kind: z.enum(["media", "achievement"]), id: uuid,
      action: z.enum(["edit", "submit", "approve", "publish", "unpublish", "withdraw", "archive"]) }).safeParse(req.params);
    if (!parsed.success) return void res.sendStatus(404);
    const { id, kind, action } = parsed.data;
    const actor = res.locals.actor;
    if (["approve", "publish", "withdraw", "archive", "unpublish"].includes(action) && actor.role !== "SUPER_ADMIN") return void res.sendStatus(403);
    try {
      const outcome = await db.$transaction(async tx => {
        const row = await tx.websiteContent.findUnique({ where: { key: itemKey(kind, id) } });
        const item = decode(kind, row?.body);
        if (!item) return 404;
        if (item.phase === "ARCHIVED") return 409;
        const now = new Date().toISOString();
        let next: Item;
        switch (action) {
          case "edit": {
            if (item.phase === "PUBLISHED") return 409;
            const fields = (kind === "media" ? mediaFields : storyFields).safeParse(req.body);
            if (!fields.success) return 422;
            next = { ...item, ...fields.data, ...initial, withdrawnAt: item.withdrawnAt };
            break;
          }
          case "submit":
            if (!["DRAFT", "UNPUBLISHED"].includes(item.phase)) return 409;
            next = { ...item, phase: "PENDING" };
            break;
          case "approve": {
            if (item.phase !== "PENDING") return 409;
            const approval = z.strictObject({ consent, verified: z.literal(true) }).safeParse(req.body);
            if (!approval.success || approval.data.consent.date > now.slice(0, 10)) return 422;
            if (item.withdrawnAt && approval.data.consent.date <= item.withdrawnAt.slice(0, 10)) return 422;
            if ("displayName" in item && (!item.displayName || !item.college || approval.data.consent.person === "NONE")) return 422;
            if ("category" in item && ["Leadership", "Student achievement", "Felicitation"].includes(item.category) && approval.data.consent.person === "NONE") return 422;
            next = { ...item, ...approval.data, withdrawnAt: null, reviewer: actor.id, approvedAt: now, phase: "APPROVED" };
            break;
          }
          case "publish":
            if (item.phase !== "APPROVED" || !item.verified || !currentConsent(item)) return 409;
            if ("mediaId" in item && item.mediaId) {
              const linked = await tx.websiteContent.findUnique({ where: { key: itemKey("media", item.mediaId) } });
              const photo = mediaSchema.safeParse(linked?.body).data;
              if (!photo || photo.phase !== "PUBLISHED" || !currentConsent(photo)) return 422;
            }
            next = { ...item, phase: "PUBLISHED", publishedAt: now, token: randomUUID() };
            break;
          default:
            next = { ...item, phase: action === "archive" ? "ARCHIVED" : "UNPUBLISHED",
              withdrawnAt: action === "withdraw" ? now : item.withdrawnAt, verified: false, consent: action === "withdraw" ? null : item.consent };
            if (action === "withdraw" && "mediaId" in item && item.mediaId) {
              const linked = await tx.websiteContent.findUnique({ where: { key: itemKey("media", item.mediaId) } });
              const photo = mediaSchema.safeParse(linked?.body).data;
              if (photo && photo.phase !== "ARCHIVED") {
                await save(tx, "media", item.mediaId, { ...photo, phase: "UNPUBLISHED", withdrawnAt: now, verified: false, consent: null });
                await tx.auditLog.create({ data: { actorId: actor.id, action: "CMS_MEDIA_WITHDRAW", resourceType: "WebsiteMedia", resourceId: item.mediaId } });
              }
            }
        }
        await save(tx, kind, id, next);
        await tx.auditLog.create({ data: { actorId: actor.id, action: `CMS_${kind.toUpperCase()}_${action.toUpperCase()}`,
          resourceType: kind === "media" ? "WebsiteMedia" : "WebsiteAchievement", resourceId: id } });
        return 204;
      }, { isolationLevel: "Serializable" });
      res.sendStatus(outcome);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return void res.sendStatus(409);
      throw error;
    }
  });

  app.get("/api/v1/public/media/:id/:file", async (req, res) => {
    noStore(res);
    const id = uuid.safeParse(req.params.id).data;
    const token = req.params.file.endsWith(".webp") ? uuid.safeParse(req.params.file.slice(0, -5)).data : undefined;
    if (!id || !token) return void res.sendStatus(404);
    const row = await db.websiteContent.findUnique({ where: { key: itemKey("media", id), status: "PUBLISHED" } });
    const item = mediaSchema.safeParse(row?.body).data;
    if (!item || item.phase !== "PUBLISHED" || !currentConsent(item) || item.token !== token) return void res.sendStatus(404);
    const image = await readFile(path(id, "webp")).catch(() => null);
    if (!image) return void res.sendStatus(404);
    res.type("webp").send(image);
  });
}
