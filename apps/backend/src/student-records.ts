import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import express, { type Express, type RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import type { Portal, PortalAuthorization } from "./authorization.js";
import { z } from "zod";

const storage = resolve(process.env.STUDENT_DOCUMENT_DIR ?? ".private-documents");
const marks = z.number().min(0).max(100);
const profile = z.object({ city: z.string().trim().max(100), state: z.string().trim().max(100), examName: z.string().trim().max(80), marksPercent: marks.nullable() });
const filters = z.object({
  q: z.string().trim().max(100).optional(),
  exam: z.string().trim().max(80).optional(),
  min: z.coerce.number().min(0).max(100).optional(),
  max: z.coerce.number().min(0).max(100).optional(),
  docs: z.enum(["submitted", "missing"]).optional(),
  sort: z.enum(["recent", "marks"]).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
});
const documents = { select: { id: true, originalName: true, status: true, sizeBytes: true } } as const;

export function mountStudentRecords(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  const router = express.Router();
  app.use("/api/v1/records", router);
  const requirePortal = (portal: Portal): RequestHandler => async (req, res, next) => {
    const user = await authorize(req, res, portal);
    if (!user) return;
    res.locals.user = user;
    next();
  };
  router.use("/admin", requirePortal("admin"));
  router.use("/student", requirePortal("student"));
  router.get("/admin/students", async (req, res) => {
    const parsed = filters.safeParse(req.query);
    if (!parsed.success) return void res.sendStatus(422);
    const { q, exam, min, max, docs, sort, page } = parsed.data;
    if (min !== undefined && max !== undefined && min > max) return void res.sendStatus(422);
    res.json(await db.user.findMany({
      where: { role: "STUDENT",
        OR: q ? [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] : undefined,
        AND: docs === "submitted" ? [{ student: { is: { documents: { some: {} } } } }]
          : docs === "missing" ? [{ OR: [{ student: { is: null } }, { student: { is: { documents: { none: {} } } } }] }] : undefined,
        student: exam || min !== undefined || max !== undefined ? { is: {
          examName: exam ? { contains: exam, mode: "insensitive" } : undefined,
          marksPercent: min !== undefined || max !== undefined ? { gte: min, lte: max } : undefined,
        } } : undefined },
      select: { id: true, name: true, email: true, mobile: true, emailVerified: true, createdAt: true, student: {
        select: { firstName: true, lastName: true, city: true, state: true, phone: true, examName: true, marksPercent: true, profileCompletion: true, documents },
      } }, orderBy: [
        sort === "recent" ? { createdAt: "desc" } : sort === "marks" ? { student: { marksPercent: { sort: "desc", nulls: "last" } } } : { name: "asc" },
        { id: "asc" },
      ], skip: page ? (page - 1) * 20 : undefined, take: page ? 21 : 100,
    }));
  });
  router.get("/student/profile", async (_req, res) => {
    res.json(await db.studentProfile.findUnique({ where: { userId: res.locals.user.id }, select: { city: true, state: true, examName: true, marksPercent: true, documents } }));
  });
  router.put("/student/profile", async (req, res) => {
    const parsed = profile.safeParse(req.body);
    if (!parsed.success) return void res.sendStatus(422);
    const user = res.locals.user;
    const fields = parsed.data;
    const profileCompletion = 20 * [true, !!fields.city, !!fields.state, !!fields.examName, fields.marksPercent !== null].filter(Boolean).length;
    const data = { ...fields, profileCompletion };
    await db.studentProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, firstName: user.name, ...data }, update: data });
    res.sendStatus(204);
  });
  router.post("/student/documents", express.raw({ type: "application/pdf", limit: "8mb" }), async (req, res) => {
    const filename = z.string().regex(/^[\w .()-]{1,110}\.pdf$/i).safeParse(req.get("X-File-Name"));
    const file = req.body;
    if (!filename.success || !Buffer.isBuffer(file) || file.subarray(0, 5).toString() !== "%PDF-") return void res.sendStatus(422);
    const user = res.locals.user;
    const current = await db.studentProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, firstName: user.name }, update: {} });
    const type = await db.documentType.upsert({ where: { slug: "academic-record" }, create: { slug: "academic-record", name: "Academic record" }, update: {} });
    const objectKey = randomUUID() + ".pdf";
    await mkdir(storage, { recursive: true, mode: 0o700 });
    await writeFile(resolve(storage, objectKey), file, { flag: "wx", mode: 0o600 });
    try {
      await db.studentDocument.create({ data: { studentId: current.id, typeId: type.id, originalName: filename.data, objectKey, mimeType: "application/pdf", sizeBytes: file.length } });
    } catch (error) {
      await unlink(resolve(storage, objectKey)).catch(() => undefined);
      throw error;
    }
    res.sendStatus(201);
  });
  const download = (scope: "admin" | "student"): RequestHandler => async (req, res, next) => {
    if (typeof req.params.id !== "string") return void res.sendStatus(404);
    const doc = await db.studentDocument.findFirst({ where: { id: req.params.id, ...(scope === "student" ? { student: { userId: res.locals.user.id } } : {}) } });
    if (!doc || !/^[a-f0-9-]{36}\.pdf$/.test(doc.objectKey)) return void res.sendStatus(404);
    res.set("X-Content-Type-Options", "nosniff");
    res.download(doc.objectKey, doc.originalName, { root: storage, dotfiles: "allow" }, error => {
      if (!error) return;
      if (!res.headersSent && (error as NodeJS.ErrnoException).code === "ENOENT") {
        res.removeHeader("Content-Disposition");
        res.sendStatus(404);
        return;
      }
      next(error);
    });
  };
  router.get("/admin/documents/:id", download("admin"));
  router.get("/student/documents/:id", download("student"));
}
