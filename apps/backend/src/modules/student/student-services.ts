import { Prisma, type PrismaClient } from "@prisma/client";
import { Router, type Express, type Request, type Response } from "express";
import { z } from "zod";
import type { Portal, PortalAuthorization } from "../../authorization.js";
import { activeCounsellor } from "../crm/scheduling.js";

const id = z.string().min(1).max(100);
const title = z.string().trim().min(1).max(150);
const body = z.string().trim().min(1).max(2500);
const date = z.iso.datetime({ offset: true }).transform(value => new Date(value));
const sourceUrl = z.url({ protocol: /^https$/ }).max(500).refine(value => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
});
const deadlineFields = { id: true, title: true, authority: true, sourceUrl: true, dueAt: true } as const;
export const documentRecord = {
  id: true, originalName: true, status: true, createdAt: true, requirementId: true, replacesId: true,
  replacement: { select: { id: true } },
} as const;

function failure(res: Response, status: number, message: string) {
  return res.status(status).json({ success: false, error: { code: status === 404 ? "NOT_FOUND" : status === 409 ? "CONFLICT" : "INVALID_INPUT", message } });
}

export function mountStudentServices(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  function routerFor(portal: Portal, prefix: string) {
    const router = Router();
    app.use(prefix, router);
    const handle = (handler: (req: Request, res: Response, userId: string) => Promise<unknown>) => async (req: Request, res: Response) => {
      const actor = await authorize(req, res, portal);
      if (!actor) return;
      try { await handler(req, res, actor.id); }
      catch (error) {
        if (error instanceof z.ZodError) return void failure(res, 422, "Check the supplied fields and try again.");
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
          return void failure(res, 409, "This record changed. Refresh and try again.");
        }
        throw error;
      }
    };
    return { router, handle };
  }
  const office = routerFor("admin", "/api/v1/admin/crm/student-services");
  const portal = routerFor("student", "/api/v1/student/portal/services");
  const counsellor = routerFor("counsellor", "/api/v1/counsellor/crm/student-services");

  office.router.get("/requirements", office.handle(async (req, res) => {
    const { studentId } = z.object({ studentId: id.optional() }).parse(req.query);
    const items = await db.studentDocumentRequirement.findMany({
      where: { studentId, withdrawnAt: null }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
      include: { student: { select: { firstName: true, lastName: true } },
        documents: { where: { replacement: null }, select: documentRecord } },
    });
    res.json({ data: items });
  }));
  office.router.post("/requirements", office.handle(async (req, res, actorId) => {
    const data = z.object({ studentId: id, title, instructions: body, dueAt: date.optional() }).strict().parse(req.body);
    if (data.dueAt && data.dueAt <= new Date()) return failure(res, 422, "Use a future due date.");
    const row = await db.$transaction(async tx => {
      if (!await tx.studentProfile.findUnique({ where: { id: data.studentId }, select: { id: true } })) return null;
      const requirement = await tx.studentDocumentRequirement.create({ data, select: { id: true } });
      await tx.studentNotification.create({ data: { studentId: data.studentId, kind: "DOCUMENT_REQUESTED" } });
      await tx.auditLog.create({ data: { actorId, action: "CRM_DOCUMENT_REQUESTED", resourceType: "StudentDocumentRequirement", resourceId: requirement.id } });
      return requirement;
    });
    if (!row) return failure(res, 404, "Student unavailable.");
    res.status(201).json({ data: row });
  }));
  office.router.delete("/requirements/:id", office.handle(async (req, res, actorId) => {
    const key = id.parse(req.params.id);
    await db.$transaction(async tx => {
      const changed = await tx.studentDocumentRequirement.updateMany({ where: { id: key, withdrawnAt: null }, data: { withdrawnAt: new Date() } });
      if (changed.count) await tx.auditLog.create({ data: { actorId, action: "CRM_DOCUMENT_REQUEST_WITHDRAWN", resourceType: "StudentDocumentRequirement", resourceId: key } });
    });
    res.sendStatus(204);
  }));
  portal.router.get("/requirements", portal.handle(async (_req, res, userId) => {
    const requirements = await db.studentDocumentRequirement.findMany({
      where: { student: { userId }, withdrawnAt: null }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
      select: { id: true, title: true, instructions: true, dueAt: true,
        documents: { where: { replacement: null }, select: documentRecord } },
    });
    res.json(requirements);
  }));

  portal.router.put("/choices/:id/share", portal.handle(async (req, res, userId) => {
    const key = id.parse(req.params.id);
    const { share } = z.object({ share: z.boolean() }).strict().parse(req.body);
    const result = await db.$transaction(async tx => {
      const list = await tx.studentChoiceList.findFirst({ where: { id: key, student: { userId } }, select: { studentId: true } });
      if (!list) return "missing";
      const assignment = share ? await tx.counsellorAssignment.findFirst({
        where: { studentId: list.studentId, endedAt: null, counsellor: activeCounsellor },
        orderBy: [{ assignedAt: "desc" }, { id: "desc" }], select: { id: true },
      }) : null;
      if (share && !assignment) return "unassigned";
      await tx.studentChoiceList.update({ where: { id: key }, data: { sharedAssignmentId: assignment?.id ?? null } });
      return "saved";
    }, { isolationLevel: "Serializable" });
    if (result === "missing") return failure(res, 404, "Choice list unavailable.");
    if (result === "unassigned") return failure(res, 409, "An active counsellor assignment is required.");
    res.sendStatus(204);
  }));
  counsellor.router.get("/choices", counsellor.handle(async (_req, res, userId) => {
    const items = await db.studentChoiceList.findMany({
      where: { sharedAssignment: { endedAt: null, counsellor: { ...activeCounsellor, userId } } },
      select: { id: true, name: true, student: { select: { firstName: true, lastName: true } },
        choices: { orderBy: { position: "asc" }, select: { position: true, course: true, notes: true, college: { select: { name: true } } } } },
      orderBy: [{ name: "asc" }, { id: "asc" }], take: 100,
    });
    res.json({ data: items });
  }));

  office.router.get("/resources", office.handle(async (_req, res) => {
    res.json({ data: await db.studentResource.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100 }) });
  }));
  office.router.post("/resources", office.handle(async (req, res) => {
    const { approved, ...data } = z.object({ title, category: title, summary: body, sourceUrl, approved: z.boolean() }).strict().parse(req.body);
    const resource = await db.studentResource.create({ data: { ...data, approvedAt: approved ? new Date() : null }, select: { id: true } });
    res.status(201).json({ data: resource });
  }));
  office.router.patch("/resources/:id", office.handle(async (req, res) => {
    const { approved } = z.object({ approved: z.boolean() }).strict().parse(req.body);
    const result = await db.studentResource.updateMany({ where: { id: id.parse(req.params.id) }, data: { approvedAt: approved ? new Date() : null } });
    if (!result.count) return failure(res, 404, "Resource unavailable.");
    res.sendStatus(204);
  }));
  portal.router.get("/resources", portal.handle(async (req, res) => {
    const { q, page } = z.object({ q: z.string().trim().max(100).optional(), page: z.coerce.number().int().min(1).max(1000).default(1) }).parse(req.query);
    const match = q ? { contains: q, mode: "insensitive" as const } : undefined;
    const where = { approvedAt: { not: null }, OR: match ? [{ title: match }, { category: match }, { summary: match }] : undefined };
    const [items, total] = await db.$transaction([
      db.studentResource.findMany({ where, orderBy: [{ title: "asc" }, { id: "asc" }], skip: (page - 1) * 20, take: 20,
        select: { id: true, title: true, category: true, summary: true, sourceUrl: true } }),
      db.studentResource.count({ where }),
    ]);
    res.json({ items, total, page });
  }));

  office.router.get("/deadlines", office.handle(async (_req, res) => {
    res.json({ data: await db.studentOfficialDeadline.findMany({
      select: { ...deadlineFields, publishedAt: true }, orderBy: [{ dueAt: "desc" }, { id: "desc" }], take: 100,
    }) });
  }));
  office.router.post("/deadlines", office.handle(async (req, res, actorId) => {
    const { verifiedSource, ...data } = z.object({ title, authority: title, sourceUrl, dueAt: date, verifiedSource: z.literal(true) }).strict().parse(req.body);
    if (!verifiedSource || data.dueAt <= new Date()) return failure(res, 422, "A verified source and future deadline are required.");
    const deadline = await db.$transaction(async tx => {
      const item = await tx.studentOfficialDeadline.create({ data: { ...data, publishedAt: new Date() }, select: { id: true } });
      await tx.auditLog.create({ data: { actorId, action: "CRM_OFFICIAL_DEADLINE_PUBLISHED", resourceType: "StudentOfficialDeadline", resourceId: item.id } });
      return item;
    });
    res.status(201).json({ data: deadline });
  }));
  office.router.delete("/deadlines/:id", office.handle(async (req, res, actorId) => {
    const key = id.parse(req.params.id);
    await db.$transaction(async tx => {
      const changed = await tx.studentOfficialDeadline.updateMany({ where: { id: key, publishedAt: { not: null } }, data: { publishedAt: null } });
      if (changed.count) await tx.auditLog.create({ data: { actorId, action: "CRM_OFFICIAL_DEADLINE_WITHDRAWN", resourceType: "StudentOfficialDeadline", resourceId: key } });
    });
    res.sendStatus(204);
  }));
  portal.router.get("/deadlines", portal.handle(async (_req, res) => {
    res.json(await db.studentOfficialDeadline.findMany({
      where: { publishedAt: { not: null }, dueAt: { gte: new Date() } },
      select: deadlineFields, orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: 100,
    }));
  }));
}
