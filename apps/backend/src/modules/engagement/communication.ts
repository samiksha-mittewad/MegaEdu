import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { activeCounsellor } from "../crm/scheduling.js";
import { audit, body, conflict, EngagementError, id, invalid, lastMinute, limited, missing, page, profile, title, transaction, type PortalRouter } from "./common.js";

const messageFields = { id: true, kind: true, fromStudent: true, body: true, subject: true, replyToId: true, resource: { select: { title: true, sourceUrl: true, approvedAt: true } }, readAt: true, resolvedAt: true, createdAt: true } as const;
const categories = ["ACCOUNT", "ADMISSION", "DOCUMENT", "APPOINTMENT", "PACKAGE", "PAYMENT", "RECEIPT", "REFUND", "TECHNICAL", "PRIVACY", "SAFETY"] as const;
const sensitive = ["PAYMENT", "RECEIPT", "REFUND", "PRIVACY", "SAFETY"];
const replies = { id: true, fromStudent: true, body: true, createdAt: true } as const;

export function mountCommunication(db: PrismaClient, office: PortalRouter, student: PortalRouter, staff: PortalRouter) {
  for (const [access, isStudent] of [[student, true], [staff, false]] as const) {
    const assignmentScope = (userId: string) => ({ endedAt: null, counsellor: { ...activeCounsellor, userId: isStudent ? undefined : userId },
      student: isStudent ? { userId } : undefined });
    access.router.get("/conversations", access.route(async (req, res, actor) => {
      const input = z.object({ page, q: z.string().trim().max(100).default("") }).parse(req.query);
      const q = { contains: input.q, mode: "insensitive" as const };
      const rows = await db.counsellorAssignment.findMany({ where: { ...assignmentScope(actor.id),
        ...(input.q ? { OR: [{ student: { firstName: q } }, { counsellor: { displayName: q } }] } : {}) },
        select: { id: true, counsellor: { select: { displayName: true } }, student: { select: { firstName: true, lastName: true } },
          _count: { select: { conversation: { where: { fromStudent: !isStudent, readAt: null } } } } },
        orderBy: [{ assignedAt: "desc" }, { id: "desc" }], skip: (input.page - 1) * 25, take: 25 });
      res.json(rows.map(row => ({ id: row.id, name: isStudent ? row.counsellor.displayName : [row.student.firstName, row.student.lastName].filter(Boolean).join(" "),
        unread: row._count.conversation })));
    }));
    access.router.get("/conversations/:id", access.route(async (req, res, actor) => {
      const key = id.parse(req.params.id);
      const { page: cursor, questions, q } = z.object({ page, questions: z.enum(["yes", "no"]).default("no"), q: z.string().trim().max(100).default("") }).parse(req.query);
      const rows = await db.$transaction(async tx => {
        const assignment = await tx.counsellorAssignment.findFirst({ where: { id: key, ...assignmentScope(actor.id) }, select: { id: true } });
        if (!assignment) throw missing();
        return tx.engagementMessage.findMany({ where: { assignmentId: key, kind: questions === "yes" ? { in: ["QUESTION", "ANSWER"] } : undefined,
          body: q ? { contains: q, mode: "insensitive" } : undefined }, select: messageFields,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (cursor - 1) * 30, take: 30 });
      }, { isolationLevel: "RepeatableRead" });
      res.json(rows.map(({ resource, ...message }) => ({ ...message, resource: resource?.approvedAt ? { title: resource.title, sourceUrl: resource.sourceUrl } : null })));
    }));
    access.router.post("/conversations/:id/read", access.route(async (req, res, actor) => {
      const key = id.parse(req.params.id);
      await db.engagementMessage.updateMany({ where: { assignmentId: key, assignment: assignmentScope(actor.id), fromStudent: !isStudent, readAt: null }, data: { readAt: new Date() } });
      res.sendStatus(204);
    }));
    access.router.post("/conversations/:id", access.route(async (req, res, actor) => {
      const key = id.parse(req.params.id);
      const input = z.object({ requestKey: z.uuid(), body, kind: z.enum(["MESSAGE", "QUESTION", "ANSWER"]).default("MESSAGE"),
        subject: title.optional(), replyToId: id.optional(), resourceId: id.optional() }).strict().parse(req.body);
      if (input.kind === "QUESTION" && (!isStudent || !input.subject || input.replyToId) ||
        input.kind === "ANSWER" && (isStudent || !input.replyToId || input.subject) ||
        input.kind === "MESSAGE" && (input.subject || input.replyToId) || isStudent && input.resourceId) throw invalid("Check the message type and its fields.");
      const row = await transaction(db, async tx => {
        const link = await tx.counsellorAssignment.findFirst({ where: { id: key, ...assignmentScope(actor.id) },
          select: { id: true, studentId: true } });
        if (!link) throw missing();
        const existing = await tx.engagementMessage.findUnique({ where: { requestKey: input.requestKey } });
        if (existing) {
          if (existing.assignmentId !== key || existing.fromStudent !== isStudent || existing.body !== input.body ||
            existing.kind !== input.kind || existing.resourceId !== (input.resourceId ?? null) || existing.subject !== (input.subject ?? null) || existing.replyToId !== (input.replyToId ?? null)) throw conflict("This message key is already used.");
          return { id: existing.id };
        }
        if (input.resourceId && !await tx.studentResource.findFirst({ where: { id: input.resourceId, approvedAt: { not: null } } })) throw missing();
        if (input.replyToId && !await tx.engagementMessage.findFirst({ where: { id: input.replyToId, assignmentId: key, kind: "QUESTION", resolvedAt: null } })) throw missing();
        if (await tx.engagementMessage.count({ where: { assignmentId: key, fromStudent: isStudent, createdAt: { gte: lastMinute() } } }) >= 15) throw limited();
        const result = await tx.engagementMessage.create({ data: { ...input, assignmentId: key, fromStudent: isStudent }, select: { id: true } });
        if (input.kind !== "MESSAGE" || !await tx.studentNotification.findFirst({
          where: { studentId: link.studentId, counsellorAssignmentId: isStudent ? key : null, kind: "ENGAGEMENT_MESSAGE", readAt: null },
          select: { id: true },
        })) await tx.studentNotification.create({ data: { studentId: link.studentId, counsellorAssignmentId: isStudent ? key : null,
          kind: input.kind === "QUESTION" ? "ENGAGEMENT_QUESTION" : input.kind === "ANSWER" ? "ENGAGEMENT_ANSWER" : "ENGAGEMENT_MESSAGE" } });
        return result;
      });
      res.status(201).json(row);
    }));
  }
  staff.router.get("/resources", staff.route(async (_req, res) => {
    res.json(await db.studentResource.findMany({ where: { approvedAt: { not: null } },
      select: { id: true, title: true }, orderBy: [{ title: "asc" }, { id: "asc" }], take: 100 }));
  }));
  student.router.post("/questions/:id/resolve", student.route(async (req, res, actor) => {
    const key = id.parse(req.params.id);
    const result = await db.engagementMessage.updateMany({ where: { id: key, kind: "QUESTION", resolvedAt: null,
      assignment: { endedAt: null, student: { userId: actor.id }, counsellor: activeCounsellor }, answers: { some: { kind: "ANSWER" } } }, data: { resolvedAt: new Date() } });
    if (!result.count) throw missing();
    res.sendStatus(204);
  }));

  student.router.post("/support", student.route(async (req, res, actor) => {
    const input = z.object({ category: z.enum(categories), subject: title, body }).strict().parse(req.body);
    const row = await transaction(db, async tx => {
      const studentId = (await profile(tx, actor)).id;
      if (await tx.helpTicket.count({ where: { studentId, createdAt: { gte: lastMinute() } } }) >= 3) throw limited();
      return tx.helpTicket.create({ data: { studentId, category: input.category, subject: input.subject,
        replies: { create: { fromStudent: true, body: input.body } } }, select: { id: true } });
    });
    res.status(201).json(row);
  }));
  for (const [access, isStudent] of [[student, true], [office, false]] as const) {
    const scope = (userId: string, superAdmin: boolean) => isStudent ? { student: { userId } } : superAdmin ? {} : { category: { notIn: sensitive } };
    access.router.get("/support", access.route(async (req, res, actor) => {
      const input = z.object({ page, state: z.enum(["OPEN", "IN_PROGRESS", "AWAITING_STUDENT", "RESOLVED", "CLOSED"]).optional(),
        category: z.enum(categories).optional(), q: z.string().trim().max(100).default("") }).parse(req.query);
      const accessScope = scope(actor.id, actor.role === "SUPER_ADMIN");
      if (!isStudent && input.category && sensitive.includes(input.category) && actor.role !== "SUPER_ADMIN") throw new EngagementError(403, "A super administrator handles this category.");
      const rows = await db.helpTicket.findMany({
        where: { AND: [accessScope, { category: input.category, state: input.state, ...(input.q ? { subject: { contains: input.q, mode: "insensitive" } } : {}) }] },
        select: { id: true, category: true, subject: true, state: true, priority: true, updatedAt: true, assignedToId: !isStudent },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip: (input.page - 1) * 25, take: 25 });
      res.json(rows);
    }));
    access.router.get("/support/:id", access.route(async (req, res, actor) => {
      const cursor = page.parse(req.query.page);
      const row = await db.helpTicket.findFirst({ where: { id: id.parse(req.params.id), ...scope(actor.id, actor.role === "SUPER_ADMIN") },
        select: { id: true, subject: true, state: true, updatedAt: true, category: true, priority: true, assignedToId: !isStudent,
          replies: { where: isStudent ? { internal: false } : undefined, select: { ...replies, internal: !isStudent },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (cursor - 1) * 30, take: 30 } } });
      if (!row) throw missing();
      res.json(row);
    }));
    access.router.post("/support/:id/replies", access.route(async (req, res, actor) => {
      const key = id.parse(req.params.id);
      const input = z.object({ body, internal: z.boolean().default(false) }).strict().parse(req.body);
      if (isStudent && input.internal) throw invalid("Students can only send a visible reply.");
      await transaction(db, async tx => {
        const ticket = await tx.helpTicket.findFirst({ where: { id: key, ...scope(actor.id, actor.role === "SUPER_ADMIN") },
          select: { id: true, state: true, studentId: true } });
        if (!ticket) throw missing();
        if (ticket.state === "CLOSED") throw conflict("This ticket is closed. Create a new ticket for further help.");
        if (await tx.helpReply.count({ where: { ticketId: key, fromStudent: isStudent, createdAt: { gte: lastMinute() } } }) >= 10) throw limited();
        await tx.helpReply.create({ data: { ticketId: key, ...input, fromStudent: isStudent } });
        const reopened = isStudent && ["RESOLVED", "AWAITING_STUDENT"].includes(ticket.state);
        await tx.helpTicket.update({ where: { id: key }, data: { updatedAt: new Date(), state: reopened ? "OPEN" : undefined, resolvedAt: reopened ? null : undefined } });
        if (!isStudent && !input.internal) await tx.studentNotification.create({ data: { studentId: ticket.studentId, kind: "ENGAGEMENT_SUPPORT" } });
        await audit(tx, actor.id, "SUPPORT_REPLIED", "HelpTicket", key);
      });
      res.sendStatus(204);
    }));
  }
  office.router.patch("/support/:id", office.route(async (req, res, actor) => {
    const key = id.parse(req.params.id);
    const input = z.object({ state: z.enum(["OPEN", "IN_PROGRESS", "AWAITING_STUDENT", "RESOLVED", "CLOSED"]),
      priority: z.enum(["NORMAL", "HIGH", "URGENT"]), assignToSelf: z.boolean().optional() }).strict().parse(req.body);
    await transaction(db, async tx => {
      const ticket = await tx.helpTicket.findFirst({ where: { id: key, category: actor.role === "SUPER_ADMIN" ? undefined : { notIn: sensitive } },
        select: { state: true, studentId: true, resolvedAt: true } });
      if (!ticket) throw missing();
      if (input.state === "CLOSED" && !["RESOLVED", "CLOSED"].includes(ticket.state)) throw conflict("Resolve the ticket before closing.");
      await tx.helpTicket.update({ where: { id: key }, data: { state: input.state, priority: input.priority, assignedToId: input.assignToSelf ? actor.id : undefined,
        resolvedAt: ["RESOLVED", "CLOSED"].includes(input.state) ? ticket.resolvedAt ?? new Date() : null } });
      if (ticket.state !== input.state) await tx.studentNotification.create({ data: { studentId: ticket.studentId, kind: "ENGAGEMENT_SUPPORT" } });
      await audit(tx, actor.id, "SUPPORT_UPDATED", "HelpTicket", key);
    });
    res.sendStatus(204);
  }));
}
