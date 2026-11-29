import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import express, { type Express, type RequestHandler } from "express";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { Portal, PortalAuthorization } from "./authorization.js";
import { z } from "zod";
import { academicsSchema, withProfileCompletion } from "./student-academics.js";

const storage = resolve(process.env.STUDENT_DOCUMENT_DIR ?? ".private-documents");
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
  router.use("/counsellor", requirePortal("counsellor"));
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
    const parsed = academicsSchema.safeParse(req.body);
    if (!parsed.success) return void res.sendStatus(422);
    const user = res.locals.user;
    const data = withProfileCompletion(parsed.data);
    await db.studentProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, firstName: user.name, ...data }, update: data });
    res.sendStatus(204);
  });
  const uploadDocument = (context: "general" | "requirement" | "replacement"): RequestHandler => async (req, res) => {
    const filename = z.string().regex(/^[\w .()-]{1,110}\.pdf$/i).safeParse(req.get("X-File-Name"));
    const target = z.string().min(1).max(100).safeParse(req.params.id);
    const file = req.body;
    if (!filename.success || (context !== "general" && !target.success) || !Buffer.isBuffer(file) || file.subarray(0, 5).toString() !== "%PDF-") {
      return void res.sendStatus(422);
    }
    const user = res.locals.user;
    const objectKey = randomUUID() + ".pdf";
    const filePath = resolve(storage, objectKey);
    await mkdir(storage, { recursive: true, mode: 0o700 });
    await writeFile(filePath, file, { flag: "wx", mode: 0o600 });
    let committed = false;
    try {
      const status = await db.$transaction(async tx => {
        const previous = context === "replacement" ? await tx.studentDocument.findFirst({
          where: { id: target.data, student: { userId: user.id } },
          select: { id: true, studentId: true, typeId: true, status: true, requirementId: true,
            requirement: { select: { withdrawnAt: true } }, replacement: { select: { id: true } } },
        }) : null;
        const requirement = context === "requirement" ? await tx.studentDocumentRequirement.findFirst({
          where: { id: target.data, withdrawnAt: null, student: { userId: user.id } },
          select: { id: true, studentId: true, _count: { select: { documents: true } } },
        }) : null;
        if ((context === "replacement" && !previous) || (context === "requirement" && !requirement)) return 404;
        if (previous && (previous.replacement || previous.requirement?.withdrawnAt || !["REJECTED", "REPLACEMENT_REQUESTED"].includes(previous.status))) return 409;
        if (requirement?._count.documents) return 409;
        const studentId = previous?.studentId ?? requirement?.studentId ?? (await tx.studentProfile.upsert({
          where: { userId: user.id }, create: { userId: user.id, firstName: user.name }, update: {}, select: { id: true },
        })).id;
        const typeId = previous?.typeId ?? (await tx.documentType.upsert({
          where: { slug: "academic-record" }, create: { slug: "academic-record", name: "Academic record" }, update: {}, select: { id: true },
        })).id;
        await tx.studentDocument.create({ data: {
          studentId, typeId, originalName: filename.data, objectKey, mimeType: "application/pdf", sizeBytes: file.length,
          requirementId: previous?.requirementId ?? requirement?.id, replacesId: previous?.id,
        } });
        return 201;
      }, { isolationLevel: context === "general" ? "ReadCommitted" : "Serializable" });
      committed = status === 201;
      res.sendStatus(status);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) {
        res.sendStatus(409);
        return;
      }
      throw error;
    } finally {
      if (!committed) await unlink(filePath).catch(() => undefined);
    }
  };
  const pdf = express.raw({ type: "application/pdf", limit: "8mb" });
  router.post("/student/documents", pdf, uploadDocument("general"));
  router.post("/student/requirements/:id/upload", pdf, uploadDocument("requirement"));
  router.post("/student/documents/:id/replace", pdf, uploadDocument("replacement"));
  const download = (scope: "admin" | "student" | "counsellor"): RequestHandler => async (req, res, next) => {
    if (typeof req.params.id !== "string") return void res.sendStatus(404);
    const userId = res.locals.user.id;
    const student = scope === "student" ? { userId } : scope === "counsellor" ? {
      assignments: { some: { endedAt: null, counsellor: { userId, active: true } } },
    } : undefined;
    const doc = await db.studentDocument.findFirst({ where: { id: req.params.id, student } });
    if (!doc || !/^[a-f0-9-]{36}\.pdf$/.test(doc.objectKey)) return void res.sendStatus(404);
    if (scope === "counsellor") await db.auditLog.create({ data: { actorId: userId, action: "COUNSELLING_DOCUMENT_ACCESSED", resourceType: "StudentDocument", resourceId: doc.id } });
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
  router.get("/counsellor/documents/:id", download("counsellor"));
}
