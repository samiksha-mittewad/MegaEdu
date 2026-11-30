import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import express from "express";
import sharp from "sharp";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { mountPublicSite } from "../src/modules/public-site/routes.js";
import { importAchievementDrafts, managedAchievements, mountWebsiteMedia } from "../src/modules/public-site/media.js";

describe.runIf(process.env.RUN_STUDENT_DB_TESTS === "1")("CMS media consent and withdrawal", () => {
  const db = new PrismaClient();
  const owner = randomUUID();
  const administrator = randomUUID();
  const ids: string[] = [];
  let directory: string | undefined;
  const auth: PortalAuthorization = async (req, res) => {
    const role = req.get("X-QA-Role");
    if (!role) { res.sendStatus(401); return; }
    if (role !== "SUPER_ADMIN" && role !== "ADMIN") { res.sendStatus(403); return; }
    return { id: role === "SUPER_ADMIN" ? owner : administrator, name: "QA", email: "test@example.test", role, emailVerified: true, twoFactorEnabled: true };
  };
  afterAll(async () => {
    await db.auditLog.deleteMany({ where: { actorId: { in: [owner, administrator] } } });
    await db.websiteContent.deleteMany({ where: { OR: ids.map(id => ({ key: { endsWith: ":" + id } })) } });
    await db.user.deleteMany({ where: { id: { in: [owner, administrator] } } });
    await db.$disconnect();
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it("quarantines uploads, verifies consent, publishes a derivative and revokes its old URL", async () => {
    directory = await mkdtemp(join(tmpdir(), "megaedu-media-test-"));
    const previous = process.env.WEBSITE_MEDIA_DIR;
    process.env.WEBSITE_MEDIA_DIR = directory;
    const app = express();
    app.use(express.json());
    mountWebsiteMedia(app, db, auth);
    mountPublicSite(app, db, auth);
    if (previous === undefined) delete process.env.WEBSITE_MEDIA_DIR;
    else process.env.WEBSITE_MEDIA_DIR = previous;
    const client = request(app);
    const base = "/api/v1/admin/content/library";
    const role = { "X-QA-Role": "SUPER_ADMIN" };
    const regular = { "X-QA-Role": "ADMIN" };
    await db.user.createMany({ data: [
      { id: owner, email: owner + "@example.test", role: "SUPER_ADMIN" },
      { id: administrator, email: administrator + "@example.test", role: "ADMIN" },
    ] });
    const upload = base + "/media/upload?caption=QA%20portrait&category=Student%20achievement";
    const jpeg = await sharp({ create: { width: 24, height: 24, channels: 3, background: "teal" } }).jpeg().withMetadata({ orientation: 1 }).toBuffer();
    await client.post(upload).type("image/jpeg").send(jpeg).expect(401);
    await client.post(upload).set(regular).type("image/jpeg").send(Buffer.from("Not an image")).expect(415);
    await client.post(upload).set(regular).type("image/jpeg").send(jpeg.subarray(0, 12)).expect(422);
    await client.post(upload).set(regular).type("image/jpeg").send(Buffer.alloc(8 * 1024 * 1024 + 1)).expect(413);
    const saved = await client.post(upload).set(regular).type("image/jpeg").send(jpeg).expect(201);
    const image = saved.body.id as string;
    ids.push(image);
    await client.get(base + "/media/" + image + "/preview").expect(401);
    await client.get(base + "/media/" + image + "/preview").set("X-QA-Role", "COUNSELLOR").expect(403);
    await client.get(base + "/media/not-a-uuid/preview").set(role).expect(404);
    const preview = await client.get(base + "/media/" + image + "/preview").set(regular).expect(200);
    expect(preview.headers["cache-control"]).toContain("no-store");
    const derivative = await sharp(preview.body).metadata();
    expect(derivative.format).toBe("webp");
    expect(derivative.exif).toBeUndefined();
    await client.get("/api/v1/public/media/" + image + "/" + randomUUID() + ".webp").expect(404);
    const storyFields = { displayName: "QA Student " + randomUUID(), college: "QA college", course: "", year: null, description: "", mediaId: image };
    const story = await client.post(base + "/achievement").set(regular).send(storyFields).expect(201);
    ids.push(story.body.id);
    expect(await managedAchievements(db)).not.toContainEqual(expect.objectContaining({ id: story.body.id }));
    const action = (kind: string, id: string, name: string) => client.post(`${base}/${kind}/${id}/${name}`);
    await action("media", image, "publish").set(role).send({}).expect(409);
    await action("media", image, "submit").set(regular).send({}).expect(204);
    const approval = { verified: true, consent: { person: "MINOR_OR_UNKNOWN", date: "2024-01-01", evidence: "QA-EVIDENCE", usage: "WEBSITE", guardian: true } };
    await action("media", image, "approve").set(regular).send(approval).expect(403);
    await action("media", image, "approve").set(role).send({ ...approval, consent: { ...approval.consent, guardian: false } }).expect(422);
    await action("media", image, "approve").set(role).send(approval).expect(204);
    await action("media", image, "publish").set(role).send({}).expect(204);
    await action("achievement", story.body.id, "publish").set(role).send({}).expect(409);
    await action("achievement", story.body.id, "submit").set(regular).send({}).expect(204);
    await action("achievement", story.body.id, "approve").set(role).send(approval).expect(204);
    await action("achievement", story.body.id, "publish").set(role).send({}).expect(204);
    const visible = (await managedAchievements(db)).find(row => row.id === story.body.id);
    expect(visible).toMatchObject({ year: null, course: "" });
    expect(JSON.stringify(visible)).not.toContain("QA-EVIDENCE");
    expect(visible?.photoPath).toBeTruthy();
    await client.get(visible!.photoPath!).expect("Content-Type", /image\/webp/).expect("Cache-Control", /no-store/).expect(200);
    const pageSlug = "qa-" + randomUUID();
    ids.push(pageSlug);
    const editorial = { kind: "services", slug: pageSlug, title: "QA test content", summary: "Test editorial summary",
      content: "Test private editorial content", mediaId: image, imageAlt: "QA image" };
    await client.put("/api/v1/admin/content/draft").set(regular).send(editorial).expect(204);
    await client.post("/api/v1/admin/content/services/" + pageSlug + "/publish").set(role).send({ approved: true }).expect(204);
    const page = "/api/v1/public/content/services/" + pageSlug;
    expect((await client.get(page).expect(200)).body.image).toBe(visible!.photoPath);
    await action("achievement", story.body.id, "withdraw").set(role).send({}).expect(204);
    await client.get(visible!.photoPath!).expect(404);
    expect((await client.get(page).expect(200)).body.image).toBeUndefined();
    expect(await managedAchievements(db)).not.toContainEqual(expect.objectContaining({ id: story.body.id }));
    await action("achievement", story.body.id, "publish").set(role).send({}).expect(409);
    await action("achievement", story.body.id, "submit").set(regular).send({}).expect(204);
    await action("achievement", story.body.id, "approve").set(role).send(approval).expect(422);
    expect(await db.auditLog.count({ where: { actorId: owner, action: "CMS_MEDIA_WITHDRAW", resourceId: image } })).toBe(1);
    const replacement = await client.post(upload).set(regular).type("image/jpeg").send(jpeg).expect(201);
    const newId = replacement.body.id as string;
    ids.push(newId);
    await client.get(base + "/media/" + newId + "/preview").set(regular).expect(200);
    await action("media", newId, "publish").set(role).send({}).expect(409);
    const draftPage = { ...editorial, mediaId: newId };
    await client.put("/api/v1/admin/content/draft").set(regular).send(draftPage).expect(204);
    await client.post("/api/v1/admin/content/services/" + pageSlug + "/publish").set(role).send({ approved: true }).expect(422);
    await action("media", newId, "submit").set(regular).send({}).expect(204);
    await action("media", newId, "approve").set(role).send(approval).expect(204);
    await action("media", newId, "publish").set(role).send({}).expect(204);
    await client.post("/api/v1/admin/content/services/" + pageSlug + "/publish").set(role).send({ approved: true }).expect(204);
    const replacementUrl = (await client.get(page).expect(200)).body.image as string;
    expect(replacementUrl).not.toBe(visible!.photoPath);
    const secondSlug = "qa-" + randomUUID();
    ids.push(secondSlug);
    await client.put("/api/v1/admin/content/draft").set(regular).send({ ...draftPage, slug: secondSlug }).expect(204);
    await client.post("/api/v1/admin/content/services/" + secondSlug + "/publish").set(role).send({ approved: true }).expect(204);
    await client.get(replacementUrl).expect(200);
    await action("media", newId, "archive").set(regular).send({}).expect(403);
    await action("media", newId, "archive").set(role).send({}).expect(204);
    await action("media", newId, "publish").set(role).send({}).expect(409);
    await client.get(replacementUrl).expect(404);
    for (const url of [page, "/api/v1/public/content/services/" + secondSlug]) {
      const archived = await client.get(url).expect(200);
      expect(archived.body.image).toBeUndefined();
      expect(archived.body.title).toBe("QA test content");
    }
    await client.get(base + "/media/" + newId + "/preview").set(role).expect(200);
    expect(await db.auditLog.count({ where: { actorId: owner, action: "CMS_MEDIA_ARCHIVE", resourceId: newId } })).toBe(1);
    const importEntry = { ...storyFields, displayName: "QA Import " + randomUUID(), mediaId: null };
    expect((await importAchievementDrafts(db, [importEntry])).count).toBe(1);
    const imported = await db.websiteContent.findFirstOrThrow({ where: { body: { path: ["displayName"], equals: importEntry.displayName } } });
    ids.push(imported.key.split(":").at(-1)!);
    expect((await importAchievementDrafts(db, [importEntry])).count).toBe(0);
  });
});
