import { indiaDay } from "../crm/daily-work.js";
import { checkService } from "../commercial/ledger.js";
import { CommercialError } from "../commercial/rules.js";
import { Prisma, type PrismaClient } from "@prisma/client";
import { Router, type Express, type Request, type Response } from "express";
import { z } from "zod";
import type { Portal, PortalAuthorization } from "../../authorization.js";
import { activeCounsellor, hasMeetingConflict } from "../crm/scheduling.js";
import { documentRecord } from "../student/student-services.js";

const id = z.string().min(1).max(100);
const title = z.string().trim().min(1).max(150);
const body = z.string().trim().min(1).max(3000);
const instant = z.iso.datetime({ offset: true }).transform(value => new Date(value));
const priority = z.enum(["LOW", "NORMAL", "HIGH"]);
const publicFields = {
  id: true, kind: true, title: true, body: true, priority: true, studentOwned: true, dueAt: true,
  completedAt: true, response: true, createdAt: true,
  college: { select: { id: true, name: true, city: true, state: true, officialWebsite: true } },
} as const;
const staffFields = {
  ...publicFields, visible: true, details: true, archivedAt: true, parentId: true, choiceListId: true, assignmentId: true,
  meeting: { select: { id: true, title: true, startsAt: true, status: true } },
} as const;
const selectMeeting = { id: true, title: true, startsAt: true, status: true, durationMinutes: true, mode: true } as const;
const fields = { title, body, visible: z.boolean().default(false) };
const planDetails = z.object({ year: z.number().int().min(2000).max(2100), courses: title.optional(), locations: title.optional(), routes: title.optional() }).strict();
const preferenceDetails = z.object({
  order: z.array(z.number().int().min(1).max(50)).min(1).max(50),
  original: z.array(z.object({ collegeId: id, course: z.string().nullable(), notes: z.string().nullable() })),
});
const createEntry = z.discriminatedUnion("kind", [
  z.object({ ...fields, kind: z.literal("NOTE") }).strict(),
  z.object({ ...fields, kind: z.literal("SESSION"), meetingId: id.optional(), details: z.object({
    type: title, goals: body.optional(), assessment: body.optional(), nextSteps: body.optional(),
    actualMinutes: z.number().int().min(0).max(720).optional(),
  }).strict(), dueAt: instant.optional() }).strict(),
  z.object({ ...fields, kind: z.literal("PLAN"), details: planDetails }).strict(),
  z.object({ ...fields, kind: z.literal("TASK"), priority, dueAt: instant, studentOwned: z.boolean(), parentId: id.optional() }).strict(),
  z.object({ ...fields, kind: z.literal("RECOMMENDATION"), collegeId: id, priority, details: z.object({ course: title.optional(), source: z.url({ protocol: /^https$/ }).max(500).optional() }).strict().optional() }).strict(),
  z.object({ ...fields, kind: z.literal("PREFERENCE_PROPOSAL"), choiceListId: id, order: z.array(z.number().int().min(1).max(50)).min(1).max(50).optional() }).strict(),
]);
const schedule = z.object({ title, startsAt: instant, durationMinutes: z.number().int().min(10).max(180), mode: z.enum(["IN_PERSON", "PHONE", "ONLINE"]) }).strict();
const limits = z.object({ page: z.coerce.number().int().min(1).max(2000).default(1), q: z.string().trim().max(100).default("") });
const assignmentScope = (userId: string) => ({ endedAt: null, counsellor: { ...activeCounsellor, userId } });
const studentScope = (userId: string) => ({ assignments: { some: assignmentScope(userId) } });
class WorkspaceError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
const unavailable = () => new WorkspaceError(404, "Record unavailable.");
const conflict = (message: string) => new WorkspaceError(409, message);
const ok = (res: Response, data: unknown, status = 200) => res.status(status).json({ success: true, data });

async function assigned(db: Prisma.TransactionClient, userId: string, studentId: string) {
  const assignment = await db.counsellorAssignment.findFirst({
    where: { ...assignmentScope(userId), studentId }, select: { id: true, studentId: true, counsellorId: true },
  });
  if (!assignment) throw unavailable();
  return assignment;
}
const audited = (db: Prisma.TransactionClient, actorId: string, action: string, resourceType: string, resourceId: string) =>
  db.auditLog.create({ data: { actorId, action, resourceType, resourceId } });

export function mountCounsellorWorkspace(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  const serial = <T>(write: (tx: Prisma.TransactionClient) => Promise<T>) => db.$transaction(write, { isolationLevel: "Serializable" });
  function mount(portal: Portal, path: string) {
    const router = Router();
    app.use(path, router);
    const route = (handler: (req: Request, res: Response, userId: string) => Promise<unknown>) => async (req: Request, res: Response) => {
      const user = await authorize(req, res, portal);
      if (!user) return;
      try { await handler(req, res, user.id); }
      catch (error) {
        const handled = error instanceof WorkspaceError || error instanceof CommercialError ? error
          : error instanceof z.ZodError ? new WorkspaceError(422, "Check the supplied fields.")
          : error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034", "P2025"].includes(error.code) ? conflict("The record changed. Refresh and try again.")
          : undefined;
        if (!handled) throw error;
        res.status(handled.status).json({ success: false, error: { code: "COUNSELLOR_WORKSPACE", message: handled.message } });
      }
    };
    return { router, route };
  }
  const staff = mount("counsellor", "/api/v1/counsellor/crm/workspace");
  const student = mount("student", "/api/v1/student/portal/guidance");

  staff.router.get("/dashboard", staff.route(async (_req, res, userId) => {
    const scope = studentScope(userId);
    const owner = { userId, active: true };
    const now = new Date();
    const { start, end } = indiaDay(now);
    const [profile, students, meetings, tasks, followUps, recentAssignments, responses] = await db.$transaction([
      db.counsellorProfile.findUnique({ where: { userId }, select: { displayName: true, specialisation: true, active: true } }),
      db.studentProfile.count({ where: scope }),
      db.meeting.findMany({ where: { counsellor: owner, student: scope, status: "SCHEDULED", startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, select: selectMeeting, take: 30 }),
      db.counsellingEntry.findMany({ where: { assignment: assignmentScope(userId), kind: "TASK", archivedAt: null },
        select: { ...staffFields, student: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { dueAt: "asc" }, take: 100 }),
      db.crmTask.findMany({ where: { lead: { owner, status: { notIn: ["CONVERTED", "LOST"] } }, completedAt: null, dueAt: { lt: end } }, orderBy: { dueAt: "asc" },
        select: { id: true, title: true, dueAt: true, lead: { select: { name: true } } }, take: 100 }),
      db.counsellorAssignment.findMany({ where: { ...assignmentScope(userId), assignedAt: { gte: new Date(start.getTime() - 6 * 86_400_000), lte: now } },
        select: { id: true, assignedAt: true, student: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { assignedAt: "desc" }, take: 10 }),
      db.counsellingEntry.findMany({ where: { assignment: assignmentScope(userId), archivedAt: null, visible: true, response: { not: null } },
        select: { id: true, title: true, response: true, updatedAt: true, student: { select: { id: true, firstName: true, lastName: true } } },
        orderBy: { updatedAt: "desc" }, take: 15 }),
    ]);
    ok(res, { profile, students, meetings, tasks, followUps, recentAssignments, responses, asOf: now });
  }));
  const alerts = (userId: string) => ({ counsellorAssignment: assignmentScope(userId) });
  staff.router.get("/notifications", staff.route(async (_req, res, userId) => {
    const where = alerts(userId);
    const [items, unread] = await db.$transaction([
      db.studentNotification.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
        select: { id: true, kind: true, createdAt: true, readAt: true, student: { select: { id: true, firstName: true, lastName: true } } } }),
      db.studentNotification.count({ where: { ...where, readAt: null } }),
    ]);
    ok(res, { unread, items: items.map(item => ({ ...item, id: String(item.id) })) });
  }));
  staff.router.post("/notifications/read-all", staff.route(async (_req, res, userId) => {
    await db.studentNotification.updateMany({ where: { ...alerts(userId), readAt: null }, data: { readAt: new Date() } });
    res.sendStatus(204);
  }));
  staff.router.patch("/notifications/:id", staff.route(async (req, res, userId) => {
    const key = z.string().regex(/^[1-9][0-9]{0,18}$/).transform(BigInt).refine(value => value <= 9223372036854775807n).parse(req.params.id);
    const result = await db.studentNotification.updateMany({ where: { ...alerts(userId), id: key }, data: { readAt: new Date() } });
    if (!result.count) throw unavailable();
    res.sendStatus(204);
  }));
  staff.router.get("/students", staff.route(async (req, res, userId) => {
    const { q, page } = limits.parse(req.query);
    const match = { contains: q, mode: "insensitive" as const };
    const where = { ...studentScope(userId), OR: q ? [{ firstName: match }, { lastName: match }, { user: { email: match } }] : undefined };
    const [items, total] = await db.$transaction([
      db.studentProfile.findMany({ where, select: { id: true, firstName: true, lastName: true, city: true, examName: true, profileCompletion: true },
        orderBy: [{ firstName: "asc" }, { id: "asc" }], skip: (page - 1) * 20, take: 20 }),
      db.studentProfile.count({ where }),
    ]);
    ok(res, { items, total, page, pageSize: 20 });
  }));
  staff.router.get("/students/:id", staff.route(async (req, res, userId) => {
    const studentId = id.parse(req.params.id);
    const result = await db.$transaction(async tx => {
      const assignment = await assigned(tx, userId, studentId);
      return tx.studentProfile.findUnique({ where: { id: studentId },
        select: { id: true, firstName: true, lastName: true, city: true, state: true, profileCompletion: true,
          examName: true, marksPercent: true, portalDraft: true, user: { select: { email: true, emailVerified: true } },
          savedColleges: { where: { college: { lastVerifiedAt: { not: null } } }, select: { college: { select: { name: true, city: true, state: true, officialWebsite: true } } }, take: 50 },
          counsellingEntries: { where: { assignmentId: assignment.id }, select: staffFields, orderBy: { createdAt: "desc" }, take: 150 },
          crmMeetings: { where: { counsellorId: assignment.counsellorId }, select: selectMeeting, orderBy: { startsAt: "desc" }, take: 50 },
          applications: { select: { id: true, status: true, cycle: true, updatedAt: true, college: { select: { name: true } }, course: { select: { name: true } } }, take: 50, orderBy: { updatedAt: "desc" } },
          documentRequirements: { where: { withdrawnAt: null }, select: { id: true, title: true, instructions: true, dueAt: true }, take: 50 },
          documents: { select: { ...documentRecord, studentFeedback: true }, orderBy: { createdAt: "desc" }, take: 50 },
          choiceLists: { where: { sharedAssignmentId: assignment.id }, select: { id: true, name: true, choices: {
            orderBy: { position: "asc" }, select: { position: true, course: true, notes: true, college: { select: { name: true } } },
          } }, take: 50 },
        } });
    }, { isolationLevel: "RepeatableRead" });
    if (!result) throw unavailable();
    ok(res, result);
  }));
  staff.router.get("/colleges", staff.route(async (req, res) => {
    const { q, page } = limits.parse(req.query);
    const where = { lastVerifiedAt: { not: null }, name: q ? { contains: q, mode: "insensitive" as const } : undefined };
    const [items, total] = await db.$transaction([
      db.college.findMany({ where, select: { id: true, name: true, city: true, state: true, type: true, officialWebsite: true },
        orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * 20, take: 20 }),
      db.college.count({ where }),
    ]);
    ok(res, { items, total, page, pageSize: 20 });
  }));
  staff.router.post("/students/:id/entries", staff.route(async (req, res, userId) => {
    const studentId = id.parse(req.params.id);
    const input = createEntry.parse(req.body);
    const entry = await serial(async tx => {
      const assignment = await assigned(tx, userId, studentId);
      if (input.kind === "SESSION" && input.meetingId && !await tx.meeting.findFirst({ where: { id: input.meetingId, studentId, counsellorId: assignment.counsellorId } })) throw unavailable();
      if (input.kind === "TASK" && input.parentId && !await tx.counsellingEntry.findFirst({
        where: { id: input.parentId, studentId, assignmentId: assignment.id, kind: "PLAN", archivedAt: null },
      })) throw unavailable();
      if (input.kind === "TASK" && input.studentOwned && !input.visible) throw conflict("Student-owned tasks must be visible.");
      if (input.kind === "RECOMMENDATION" && !await tx.college.findFirst({ where: { id: input.collegeId, lastVerifiedAt: { not: null } } })) throw unavailable();
      let row;
      if (input.kind === "PREFERENCE_PROPOSAL") {
        const { order, ...data } = input;
        const list = await tx.studentChoiceList.findFirst({ where: { id: input.choiceListId, studentId, sharedAssignmentId: assignment.id },
          select: { choices: { orderBy: { position: "asc" }, select: { collegeId: true, course: true, notes: true } } } });
        if (!list) throw unavailable();
        if (order && (order.length !== list.choices.length || new Set(order).size !== order.length || order.some(index => index > list.choices.length))) {
          throw conflict("Enter each current choice number once.");
        }
        const details = order ? { order, original: list.choices } : undefined;
        row = await tx.counsellingEntry.create({ data: { ...data, studentId, assignmentId: assignment.id, details }, select: staffFields });
      } else {
        row = await tx.counsellingEntry.create({ data: { ...input, studentId, assignmentId: assignment.id }, select: staffFields });
      }
      await audited(tx, userId, "COUNSELLING_ENTRY_CREATED", "CounsellingEntry", row.id);
      if (row.visible) await tx.studentNotification.create({ data: { studentId, kind: "COUNSELLING_GUIDANCE" } });
      return row;
    });
    ok(res, entry, 201);
  }));
  staff.router.patch("/entries/:id", staff.route(async (req, res, userId) => {
    const key = id.parse(req.params.id);
    const input = z.object({ action: z.enum(["share", "unshare", "complete", "reopen", "archive"]) }).strict().parse(req.body);
    await serial(async tx => {
      const item = await tx.counsellingEntry.findFirst({ where: { id: key, assignment: assignmentScope(userId), archivedAt: null } });
      if (!item) throw unavailable();
      const { action } = input;
      if ((action === "complete" || action === "reopen") && item.kind !== "TASK") throw conflict("Only tasks can be marked complete.");
      if (action === "unshare" && item.studentOwned) throw conflict("Archive the student-owned task to remove it from the student view.");
      if (action === "share" && item.kind === "PREFERENCE_PROPOSAL" && !await tx.studentChoiceList.findFirst({
        where: { id: item.choiceListId ?? "", sharedAssignmentId: item.assignmentId },
      })) throw conflict("The underlying choice list is no longer shared.");
      await tx.counsellingEntry.update({ where: { id: key }, data: {
        visible: action === "share" ? true : action === "unshare" ? false : undefined,
        completedAt: action === "complete" ? item.completedAt ?? new Date() : action === "reopen" ? null : undefined,
        archivedAt: action === "archive" ? new Date() : undefined,
      } });
      await audited(tx, userId, "COUNSELLING_ENTRY_" + action.toUpperCase(), "CounsellingEntry", key);
      if (action === "share" && !item.visible) await tx.studentNotification.create({ data: { studentId: item.studentId, kind: "COUNSELLING_GUIDANCE" } });
    });
    res.sendStatus(204);
  }));
  student.router.get("/entries", student.route(async (_req, res, userId) => {
    const entries = await db.counsellingEntry.findMany({
      where: { student: { userId }, visible: true, archivedAt: null }, select: { ...publicFields, details: true },
      orderBy: { createdAt: "desc" }, take: 150,
    });
    res.json(entries.map(({ details, ...entry }) => {
      const proposal = entry.kind === "PREFERENCE_PROPOSAL" ? preferenceDetails.safeParse(details) : undefined;
      const plan = entry.kind === "PLAN" ? planDetails.safeParse(details) : undefined;
      return { ...entry, order: proposal?.success ? proposal.data.order : null, plan: plan?.success ? plan.data : null };
    }));
  }));
  student.router.patch("/entries/:id", student.route(async (req, res, userId) => {
    const key = id.parse(req.params.id);
    const { action } = z.object({ action: z.enum(["complete", "interested", "accepted", "declined", "discuss"]) }).strict().parse(req.body);
    await serial(async tx => {
      const item = await tx.counsellingEntry.findFirst({ where: { id: key, student: { userId }, visible: true, archivedAt: null },
        select: { kind: true, studentOwned: true, completedAt: true, response: true, details: true, choiceListId: true, assignmentId: true, studentId: true } });
      if (!item) throw unavailable();
      if (action === "complete" ? item.kind !== "TASK" || !item.studentOwned : !["RECOMMENDATION", "PREFERENCE_PROPOSAL"].includes(item.kind)) throw unavailable();
      if (action === "complete" ? item.completedAt : item.response === action) return;
      if (item.response === "accepted") throw conflict("This proposal has already been accepted.");
      if (action === "accepted") {
        if (item.kind !== "PREFERENCE_PROPOSAL") throw unavailable();
        const proposal = preferenceDetails.safeParse(item.details);
        const list = await tx.studentChoiceList.findFirst({ where: {
          id: item.choiceListId ?? "", studentId: item.studentId, sharedAssignmentId: item.assignmentId,
          sharedAssignment: { endedAt: null, counsellor: activeCounsellor },
        }, select: { id: true, choices: { orderBy: { position: "asc" }, select: { collegeId: true, course: true, notes: true } } } });
        if (!list || !proposal.success || proposal.data.original.length !== list.choices.length ||
          !proposal.data.original.every((choice, index) => {
            const current = list.choices[index];
            return choice.collegeId === current.collegeId && choice.course === current.course && choice.notes === current.notes;
          })) {
          throw conflict("The choice list or assignment changed. Ask for a new proposal.");
        }
        await tx.studentChoice.deleteMany({ where: { listId: list.id } });
        await tx.studentChoice.createMany({ data: proposal.data.order.map((index, position) => ({
          ...list.choices[index - 1], listId: list.id, position,
        })) });
      }
      await tx.counsellingEntry.update({ where: { id: key }, data: action === "complete" ? { completedAt: new Date() } : { response: action } });
      await audited(tx, userId, "STUDENT_GUIDANCE_RESPONSE", "CounsellingEntry", key);
    });
    res.sendStatus(204);
  }));
  staff.router.get("/resources", staff.route(async (req, res) => {
    const { q, page } = limits.parse(req.query);
    const term = { contains: q, mode: "insensitive" as const };
    const where = { approvedAt: { not: null }, OR: q ? [{ title: term }, { category: term }, { summary: term }] : undefined };
    const [items, total] = await db.$transaction([
      db.studentResource.findMany({ where, select: { id: true, title: true, category: true, summary: true, sourceUrl: true },
        orderBy: [{ title: "asc" }, { id: "asc" }], skip: (page - 1) * 20, take: 20 }),
      db.studentResource.count({ where }),
    ]);
    ok(res, { items, total, page, pageSize: 20 });
  }));
  staff.router.post("/students/:id/applications", staff.route(async (req, res, userId) => {
    const studentId = id.parse(req.params.id);
    const { collegeId, courseId, cycle } = z.object({ collegeId: id, courseId: id, cycle: z.number().int().min(2000).max(2100) }).strict().parse(req.body);
    const application = await serial(async tx => {
      await assigned(tx, userId, studentId);
      if (!await tx.college.findFirst({ where: { id: collegeId, lastVerifiedAt: { not: null } } }) ||
          !await tx.crmCourse.findFirst({ where: { id: courseId, active: true } })) throw unavailable();
      const row = await tx.crmApplication.create({ data: { studentId, collegeId, courseId, cycle }, select: { id: true } });
      await audited(tx, userId, "COUNSELLING_APPLICATION_PREPARED", "CrmApplication", row.id);
      return row;
    });
    ok(res, application, 201);
  }));
  staff.router.get("/courses", staff.route(async (_req, res) => {
    ok(res, await db.crmCourse.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" }, take: 100 }));
  }));

  staff.router.post("/students/:id/requirements", staff.route(async (req, res, userId) => {
    const studentId = id.parse(req.params.id);
    const input = z.object({ title, instructions: body, dueAt: instant.optional() }).strict().parse(req.body);
    if (input.dueAt && input.dueAt <= new Date()) throw conflict("Choose a future due date.");
    const requirement = await serial(async tx => {
      await assigned(tx, userId, studentId);
      const row = await tx.studentDocumentRequirement.create({ data: { ...input, studentId }, select: { id: true } });
      await tx.studentNotification.create({ data: { studentId, kind: "DOCUMENT_REQUESTED" } });
      await audited(tx, userId, "COUNSELLING_DOCUMENT_REQUESTED", "StudentDocumentRequirement", row.id);
      return row;
    });
    ok(res, requirement, 201);
  }));
  staff.router.patch("/students/:id/documents/:documentId", staff.route(async (req, res, userId) => {
    const studentId = id.parse(req.params.id);
    const documentId = id.parse(req.params.documentId);
    const input = z.object({ feedback: body, replace: z.boolean() }).strict().parse(req.body);
    await serial(async tx => {
      await assigned(tx, userId, studentId);
      const document = await tx.studentDocument.findFirst({ where: { id: documentId, studentId, replacement: null },
        select: { status: true, studentFeedback: true } });
      if (!document) throw unavailable();
      if (input.replace && !["UPLOADED", "UNDER_REVIEW", "REPLACEMENT_REQUESTED"].includes(document.status)) throw conflict("An administrator must review a finalized document.");
      await tx.studentDocument.update({ where: { id: documentId }, data: {
        studentFeedback: input.feedback, status: input.replace ? "REPLACEMENT_REQUESTED" : undefined,
      } });
      if ((!input.replace || document.status === "REPLACEMENT_REQUESTED") && document.studentFeedback !== input.feedback) {
        await tx.studentNotification.create({ data: { studentId, kind: "DOCUMENT_UPDATED" } });
      }
      await audited(tx, userId, "COUNSELLING_DOCUMENT_FEEDBACK", "StudentDocument", documentId);
    });
    res.sendStatus(204);
  }));
  staff.router.post("/students/:id/appointments", staff.route(async (req, res, userId) => {
    const studentId = id.parse(req.params.id);
    const { packageId, ...input } = schedule.extend({ packageId: id.optional() }).parse(req.body);
    const row = await serial(async tx => {
      const { counsellorId } = await assigned(tx, userId, studentId);
      if (input.startsAt <= new Date() || await hasMeetingConflict(tx, { ...input, counsellorId, studentId })) throw conflict("Choose a future time without a booking conflict.");
      if (packageId) await checkService(tx, { studentPlanId: packageId, studentId, startsAt: input.startsAt,
        endsAt: new Date(input.startsAt.getTime() + input.durationMinutes * 60_000), benefitKey: "session", quantity: 1 });
      const meeting = await tx.meeting.create({ data: { ...input, studentId, counsellorId, type: "CRM_COUNSELLING",
        packageUsage: packageId ? { create: { studentPlanId: packageId, benefitKey: "session", quantity: 1, actorId: userId } } : undefined }, select: selectMeeting });
      await audited(tx, userId, "COUNSELLING_APPOINTMENT_SCHEDULED", "Meeting", meeting.id);
      return meeting;
    });
    ok(res, row, 201);
  }));
  staff.router.patch("/students/:id/appointments/:meeting", staff.route(async (req, res, userId) => {
    const studentId = id.parse(req.params.id);
    const meetingId = id.parse(req.params.meeting);
    const input = z.union([schedule, z.object({ status: z.enum(["COMPLETED", "CANCELLED", "NO_SHOW"]) }).strict()]).parse(req.body);
    await serial(async tx => {
      const { counsellorId } = await assigned(tx, userId, studentId);
      const meeting = await tx.meeting.findFirst({ where: { id: meetingId, studentId, counsellorId, type: "CRM_COUNSELLING", status: "SCHEDULED" }, select: { startsAt: true, packageUsage: { select: { studentPlanId: true } } } });
      if (!meeting) throw unavailable();
      if ("status" in input) {
        if (input.status !== "CANCELLED" && meeting.startsAt > new Date()) throw conflict("Attendance can be recorded after the start.");
        await tx.meeting.update({ where: { id: meetingId }, data: input });
      } else {
        if (meeting.startsAt <= new Date() || input.startsAt <= new Date() || await hasMeetingConflict(tx, { ...input, counsellorId, studentId, meetingId })) throw conflict("Choose an available future time.");
        if (meeting.packageUsage) await checkService(tx, { studentPlanId: meeting.packageUsage.studentPlanId, studentId, startsAt: input.startsAt,
          endsAt: new Date(input.startsAt.getTime() + input.durationMinutes * 60_000), benefitKey: "session", quantity: 1, existingReservation: true });
        await tx.meeting.update({ where: { id: meetingId }, data: { ...input, externalUrl: null } });
      }
      await audited(tx, userId, "COUNSELLING_APPOINTMENT_UPDATED", "Meeting", meetingId);
    });
    res.sendStatus(204);
  }));
  staff.router.get("/availability", staff.route(async (_req, res, userId) => {
    ok(res, await db.studentAppointmentSlot.findMany({ where: { counsellor: { ...activeCounsellor, userId }, startsAt: { gt: new Date() } },
      select: { id: true, startsAt: true, durationMinutes: true, mode: true, meetingId: true }, orderBy: { startsAt: "asc" }, take: 100 }));
  }));
  staff.router.post("/availability", staff.route(async (req, res, userId) => {
    const input = schedule.omit({ title: true }).parse(req.body);
    const now = new Date();
    if (input.startsAt <= now || input.startsAt.getTime() > now.getTime() + 30 * 86_400_000) throw conflict("Publish a future slot in the next 30 days.");
    const slot = await serial(async tx => {
      const counsellor = await tx.counsellorProfile.findFirst({ where: { ...activeCounsellor, userId }, select: { id: true } });
      if (!counsellor) throw unavailable();
      const endsAt = new Date(input.startsAt.getTime() + input.durationMinutes * 60_000);
      const slotScope = { counsellorId: counsellor.id, startsAt: { lt: endsAt } };
      const meetings = await tx.meeting.findMany({ where: { ...slotScope, status: "SCHEDULED" }, select: { startsAt: true, durationMinutes: true } });
      const slots = await tx.studentAppointmentSlot.findMany({ where: { ...slotScope, meetingId: null }, select: { startsAt: true, durationMinutes: true } });
      if ([...meetings, ...slots].some(item => item.startsAt.getTime() + item.durationMinutes * 60_000 > input.startsAt.getTime())) throw conflict("This overlaps an existing slot or appointment.");
      return tx.studentAppointmentSlot.create({ data: { ...input, counsellorId: counsellor.id }, select: { id: true } });
    });
    ok(res, slot, 201);
  }));
  staff.router.delete("/availability/:id", staff.route(async (req, res, userId) => {
    const removed = await db.studentAppointmentSlot.deleteMany({ where: { id: id.parse(req.params.id), counsellor: { ...activeCounsellor, userId }, meetingId: null, startsAt: { gt: new Date() } } });
    if (!removed.count) throw unavailable();
    res.sendStatus(204);
  }));
}
