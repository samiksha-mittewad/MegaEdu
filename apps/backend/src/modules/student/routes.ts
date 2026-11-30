import { visiblePublicationIds } from "../engagement/publication.js";
import { checkService } from "../commercial/ledger.js";
import { CommercialError } from "../commercial/rules.js";
import { documentRecord } from "./student-services.js";
import { acceptInvitation } from "./invitation.js";
import { Router, type Express, type Request, type Response } from "express";
import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { PortalAuthorization } from "../../authorization.js";
import { activeCounsellor, hasMeetingConflict } from "../crm/scheduling.js";
import { academicsSchema, withProfileCompletion } from "../../student-academics.js";

const text = z.string().trim().max(100);
const title = text.min(1);
const id = z.string().min(1).max(100);
const draftSchema = z.object({
  language: text, education: text, qualification: text, board: text, passingYear: text, stream: text,
  examYear: text, rank: z.number().int().positive().nullable(), courses: text, states: text, cities: text,
  ownership: text, budgetPaise: z.number().int().nonnegative().max(1_000_000_000).nullable(),
  admissionYear: text, guidance: z.boolean(), channel: z.enum(["", "EMAIL", "PHONE"]),
  step: z.number().int().min(0).max(5),
}).partial().strict();
const profileInput = academicsSchema.extend({
  firstName: title, lastName: text, draft: draftSchema, complete: z.boolean(), consent: z.literal(true).optional(),
}).strict().refine(input => !input.complete || input.consent === true);
const collegeFields = { id: true, name: true, slug: true, city: true, state: true, type: true, officialWebsite: true, lastVerifiedAt: true } as const;
const applicationFields = { id: true, cycle: true, status: true, confirmedAt: true, updatedAt: true,
  college: { select: { id: true, name: true } }, course: { select: { name: true } } } as const;
const meetingFields = { id: true, title: true, startsAt: true, durationMinutes: true, mode: true, status: true,
  externalUrl: true, counsellor: { select: { displayName: true } } } as const;
const documentsFields = { ...documentRecord, studentFeedback: true,
  type: { select: { name: true } } } as const;
const choiceInclude = { choices: { orderBy: { position: "asc" }, include: { college: { select: collegeFields } } } } as const;
const choiceInput = z.object({ name: title, choices: z.array(z.object({ collegeId: id, course: text, notes: z.string().trim().max(500) }).strict()).max(50) }).strict();
const reminderInput = z.object({ title, startsAt: z.iso.datetime({ offset: true }).transform(value => new Date(value)) }).strict();
function fail(res: Response, status: number, message: string) {
  return res.status(status).json({ success: false, error: { code: status === 404 ? "NOT_FOUND" : status === 409 ? "CONFLICT" : "INVALID_INPUT", message } });
}

export function mountStudentPortal(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  const office = Router();
  app.use("/api/v1/admin/crm/portal-slots", office);
  office.use(async (req, res, next) => { if (await authorize(req, res, "admin")) next(); });
  office.get("/", async (_req, res) => {
    res.json({ data: await db.studentAppointmentSlot.findMany({
      where: { startsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" }, take: 100,
      select: { id: true, startsAt: true, durationMinutes: true, mode: true, meetingId: true,
        counsellor: { select: { displayName: true } } },
    }) });
  });
  office.post("/", async (req, res) => {
    const input = z.object({ counsellorId: id, startsAt: z.iso.datetime({ offset: true }).transform(value => new Date(value)),
      durationMinutes: z.number().int().min(10).max(180), mode: z.enum(["ONLINE", "PHONE", "IN_PERSON"]) }).strict().safeParse(req.body);
    if (!input.success || input.data.startsAt <= new Date()) return void fail(res, 422, "Provide a future date and a valid counsellor and duration.");
    if (!await db.counsellorProfile.findFirst({ where: { id: input.data.counsellorId, ...activeCounsellor } })) return void fail(res, 404, "Counsellor unavailable.");
    try { await db.studentAppointmentSlot.create({ data: input.data }); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return void fail(res, 409, "This counsellor already has a slot at that time.");
      throw error;
    }
    res.status(201).json({ data: null });
  });
  office.delete("/:id", async (req, res) => {
    const slotId = id.safeParse(req.params.id);
    if (!slotId.success) return void fail(res, 422, "Invalid slot.");
    const removed = await db.studentAppointmentSlot.deleteMany({ where: { id: slotId.data, meetingId: null } });
    if (!removed.count) return void fail(res, 404, "Unbooked slot unavailable.");
    res.sendStatus(204);
  });

  const router = Router();
  app.use("/api/v1/student/portal", router);

  function route(handler: (req: Request, res: Response, user: { id: string; name: string; email: string }) => Promise<unknown>) {
    return async (req: Request, res: Response) => {
      const user = await authorize(req, res, "student");
      if (!user) return;
      try {
        await handler(req, res, user);
      } catch (error) {
        if (error instanceof CommercialError) { fail(res, error.status, error.message); return; }
        if (error instanceof z.ZodError) { fail(res, 422, "Check the supplied details and try again."); return; }
        if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2025", "P2002"].includes(error.code)) {
          fail(res, 409, "The record changed. Refresh and try again.");
          return;
        }
        throw error;
      }
    };
  }
  const student = (userId: string) => ({ userId });
  const ensureProfile = (user: { id: string; name: string }) => db.studentProfile.upsert({
    where: student(user.id), create: { userId: user.id, firstName: user.name }, update: {}, select: { id: true },
  });

  router.get("/profile", route(async (_req, res, user) => {
    const profile = await db.studentProfile.findUnique({
      where: student(user.id),
      select: { firstName: true, lastName: true, city: true, state: true, examName: true, marksPercent: true,
        portalDraft: true, onboardingCompletedAt: true, profileCompletion: true },
    });
    res.json({ profile, name: user.name, email: user.email });
  }));
  router.put("/profile", route(async (req, res, user) => {
    const { firstName, lastName, draft, complete, city, state, examName, marksPercent } = profileInput.parse(req.body);
    const data = { firstName, lastName, ...withProfileCompletion({ city, state, examName, marksPercent }), portalDraft: draft };
    const profile = await db.studentProfile.upsert({ where: student(user.id),
      create: { ...data, userId: user.id, onboardingCompletedAt: complete ? new Date() : undefined },
      update: data, select: { id: true },
    });
    if (complete) await db.studentProfile.updateMany({ where: { id: profile.id, onboardingCompletedAt: null }, data: { onboardingCompletedAt: new Date() } });
    res.sendStatus(204);
  }));

  router.post("/invitation", route(async (req, res, user) => {
    const { code } = z.object({ code: z.string().trim().regex(/^[A-Za-z0-9_-]{32}$/) }).strict().parse(req.body);
    const accepted = await db.$transaction(tx => acceptInvitation(tx, code, user), { isolationLevel: "Serializable" });
    if (!accepted) return fail(res, 404, "Invitation unavailable. Check the code and your verified email.");
    res.sendStatus(204);
  }));

  router.get("/journey", route(async (_req, res, user) => {
    const scoped = { student: student(user.id) };
    const [profile, applications, meetings, documents, assignment, reminders, shortlist, documentsNeeded, nextMeeting] = await db.$transaction([
      db.studentProfile.findUnique({ where: student(user.id), select: { firstName: true, onboardingCompletedAt: true, profileCompletion: true } }),
      db.crmApplication.findMany({ where: scoped, select: applicationFields, orderBy: { updatedAt: "desc" }, take: 100 }),
      db.meeting.findMany({ where: scoped, select: meetingFields, orderBy: { startsAt: "desc" }, take: 100 }),
      db.studentDocument.findMany({ where: scoped, select: documentsFields, orderBy: { createdAt: "desc" }, take: 100 }),
      db.counsellorAssignment.findFirst({
        where: { ...scoped, endedAt: null, counsellor: { active: true, user: { staffDisabledAt: null, role: "COUNSELLOR" } } },
        select: { counsellor: { select: { displayName: true, specialisation: true } } }, orderBy: { assignedAt: "desc" },
      }),
      db.studentReminder.findMany({ where: scoped, orderBy: { startsAt: "asc" }, take: 100 }),
      db.savedCollege.count({ where: scoped }),
      db.studentDocumentRequirement.count({ where: { ...scoped, withdrawnAt: null,
        documents: { none: { replacement: null, status: { in: ["UPLOADED", "UNDER_REVIEW", "VERIFIED"] } } } } }),
      db.meeting.findFirst({ where: { ...scoped, startsAt: { gte: new Date() }, status: "SCHEDULED" },
        orderBy: { startsAt: "asc" }, select: meetingFields }),
    ]);
    res.json({ profile, applications, meetings, documents, counsellor: assignment?.counsellor ?? null, reminders, shortlist, documentsNeeded, nextMeeting, asOf: new Date().toISOString() });
  }));

  router.get("/applications/:id", route(async (req, res, user) => {
    const application = await db.crmApplication.findFirst({ where: { id: id.parse(req.params.id), student: student(user.id) }, select: applicationFields });
    if (!application) return fail(res, 404, "Application unavailable.");
    res.json(application);
  }));

  router.get("/colleges", route(async (req, res, user) => {
    const query = z.object({ q: text.optional(), state: text.optional(), city: text.optional(), type: text.optional(),
      page: z.coerce.number().int().min(1).max(10000).default(1), sort: z.enum(["name", "recent"]).default("name"),
      suggested: z.enum(["yes", "no"]).default("no"), colleges: z.string().max(405).optional(),
    }).parse(req.query);
    const match = (value?: string) => value ? { contains: value, mode: "insensitive" as const } : undefined;
    const profile = query.suggested === "yes" ? await db.studentProfile.findUnique({ where: student(user.id), select: { portalDraft: true } }) : null;
    const draft = draftSchema.safeParse(profile?.portalDraft);
    const preferences = draft.success ? draft.data : {};
    const locations = (value?: string) => value?.split(",").map(part => part.trim()).filter(Boolean).slice(0, 10) ?? [];
    const reasons = [...locations(preferences.states).map(value => ({ state: match(value) })),
      ...locations(preferences.cities).map(value => ({ city: match(value) })),
      ...locations(preferences.ownership).map(value => ({ type: match(value) }))];
    const where: Prisma.CollegeWhereInput = { lastVerifiedAt: { not: null },
      name: match(query.q), city: match(query.city), state: match(query.state), type: match(query.type),
      id: query.colleges ? { in: query.colleges.split(",").slice(0, 4) } : undefined,
      OR: query.suggested === "yes" ? reasons : undefined,
    };
    const [items, total] = await db.$transaction([db.college.findMany({
      where, select: collegeFields, skip: (query.page - 1) * 12, take: 12,
      orderBy: query.sort === "recent" ? [{ lastVerifiedAt: "desc" }, { id: "asc" }] : [{ name: "asc" }, { id: "asc" }],
    }), db.college.count({ where })]);
    res.json({ items, total, page: query.page });
  }));
  router.get("/colleges/:id", route(async (req, res) => {
    const college = await db.college.findFirst({ where: { id: id.parse(req.params.id), lastVerifiedAt: { not: null } }, select: collegeFields });
    if (!college) return fail(res, 404, "College unavailable.");
    res.json(college);
  }));

  router.get("/shortlist", route(async (_req, res, user) => {
    const items = await db.savedCollege.findMany({ where: { student: student(user.id), college: { lastVerifiedAt: { not: null } } },
      select: { college: { select: collegeFields }, label: true, notes: true }, take: 200, orderBy: { createdAt: "desc" } });
    res.json(items);
  }));
  router.put("/shortlist/:id", route(async (req, res, user) => {
    const collegeId = id.parse(req.params.id);
    const data = z.object({ label: z.enum(["Highly Interested", "Considering", "Backup Option"]).nullable().optional(),
      notes: z.string().trim().max(500).optional() }).strict().parse(req.body);
    if (!await db.college.findFirst({ where: { id: collegeId, lastVerifiedAt: { not: null } }, select: { id: true } })) return fail(res, 404, "College unavailable.");
    const { id: studentId } = await ensureProfile(user);
    await db.savedCollege.upsert({ where: { studentId_collegeId: { studentId, collegeId } }, create: { studentId, collegeId, ...data }, update: data });
    res.sendStatus(204);
  }));
  router.delete("/shortlist/:id", route(async (req, res, user) => {
    await db.savedCollege.deleteMany({ where: { collegeId: id.parse(req.params.id), student: student(user.id) } });
    res.sendStatus(204);
  }));

  router.get("/choices", route(async (_req, res, user) => {
    const lists = await db.studentChoiceList.findMany({
      where: { student: student(user.id) }, select: { id: true, name: true, sharedAssignment: { select: { endedAt: true, counsellor: { select: { displayName: true, active: true, user: { select: { staffDisabledAt: true, role: true } } } } } }, ...choiceInclude }, orderBy: [{ name: "asc" }, { id: "asc" }], take: 100,
    });
    res.json(lists.map(({ sharedAssignment, ...list }) => ({
      ...list, sharedWith: sharedAssignment && !sharedAssignment.endedAt && sharedAssignment.counsellor.active &&
        !sharedAssignment.counsellor.user.staffDisabledAt && sharedAssignment.counsellor.user.role === "COUNSELLOR"
        ? sharedAssignment.counsellor.displayName : null,
    })));
  }));
  const saveChoices = (update: boolean) => route(async (req, res, user) => {
    const { name, choices } = choiceInput.parse(req.body);
    const collegeIds = [...new Set(choices.map(choice => choice.collegeId))];
    if (await db.college.count({ where: { id: { in: collegeIds }, lastVerifiedAt: { not: null } } }) !== collegeIds.length) return fail(res, 422, "Choose verified colleges.");
    const existing = update ? await db.studentChoiceList.findFirst({ where: { id: id.parse(req.params.id), student: student(user.id) }, select: { id: true } }) : null;
    if (update && !existing) return fail(res, 404, "Choice list unavailable.");
    const create = choices.map((choice, position) => ({ ...choice, position }));
    if (existing) {
      await db.$transaction(async tx => {
        await tx.studentChoiceList.update({ where: { id: existing.id }, data: { name } });
        await tx.studentChoice.deleteMany({ where: { listId: existing.id } });
        await tx.studentChoice.createMany({ data: create.map(choice => ({ ...choice, listId: existing.id })) });
      });
    } else {
      const { id: studentId } = await ensureProfile(user);
      await db.studentChoiceList.create({ data: { studentId, name, choices: { create } } });
    }
    res.sendStatus(update ? 204 : 201);
  });
  router.post("/choices", saveChoices(false));
  router.put("/choices/:id", saveChoices(true));
  router.delete("/choices/:id", route(async (req, res, user) => {
    const updated = await db.studentChoiceList.deleteMany({ where: { id: id.parse(req.params.id), student: student(user.id) } });
    if (!updated.count) return fail(res, 404, "Choice list unavailable.");
    res.sendStatus(204);
  }));

  router.post("/reminders", route(async (req, res, user) => {
    const data = reminderInput.parse(req.body);
    const { id: studentId } = await ensureProfile(user);
    res.status(201).json(await db.studentReminder.create({ data: { studentId, ...data }, select: { id: true } }));
  }));
  router.delete("/reminders/:id", route(async (req, res, user) => {
    const result = await db.studentReminder.deleteMany({ where: { student: student(user.id), id: id.parse(req.params.id) } });
    if (!result.count) return fail(res, 404, "Reminder unavailable.");
    res.sendStatus(204);
  }));

  router.get("/slots", route(async (_req, res, user) => {
    const profile = await db.studentProfile.findUnique({ where: student(user.id), select: { id: true } });
    if (!profile) return res.json([]);
    const now = new Date();
    const slots = await db.studentAppointmentSlot.findMany({
      where: { meetingId: null, startsAt: { gt: now, lte: new Date(now.getTime() + 30 * 86400000) },
        counsellor: { ...activeCounsellor, assignments: { some: { studentId: profile.id, endedAt: null } } } },
      select: { id: true, startsAt: true, durationMinutes: true, mode: true, counsellorId: true,
        counsellor: { select: { displayName: true } } }, orderBy: { startsAt: "asc" }, take: 50,
    });
    const availability = await Promise.all(slots.map(async slot => {
      if (await hasMeetingConflict(db, { ...slot, studentId: profile.id })) return null;
      const { id, startsAt, durationMinutes, mode, counsellor } = slot;
      return { id, startsAt, durationMinutes, mode, counsellor };
    }));
    res.json(availability.filter(Boolean));
  }));
  router.post("/appointments", route(async (req, res, user) => {
    const { slotId, replaces, packageId } = z.object({ slotId: id, replaces: id.optional(), packageId: id.optional() }).strict().parse(req.body);
    const result = await db.$transaction(async tx => {
      const profile = await tx.studentProfile.findUnique({ where: student(user.id), select: { id: true } });
      if (!profile) return "missing";
      const studentId = profile.id;
      const slot = await tx.studentAppointmentSlot.findFirst({
        where: { id: slotId, meetingId: null, startsAt: { gt: new Date() },
          counsellor: { ...activeCounsellor, assignments: { some: { studentId, endedAt: null } } } },
      });
      if (!slot) return "unavailable";
      const current = replaces ? await tx.meeting.findFirst({ where: {
        id: replaces, studentId, type: "CRM_COUNSELLING", status: "SCHEDULED", startsAt: { gt: new Date() },
      }, select: { id: true, packageUsage: { select: { studentPlanId: true } } } }) : null;
      if (replaces && !current) return "missing";
      const { counsellorId, startsAt, durationMinutes, mode } = slot;
      if (await hasMeetingConflict(tx, { studentId, counsellorId, startsAt, durationMinutes, meetingId: current?.id })) return "unavailable";
      const reservedPlan = current?.packageUsage?.studentPlanId;
      if (reservedPlan && packageId && reservedPlan !== packageId) return "unavailable";
      const studentPlanId = reservedPlan ?? packageId;
      if (current) await tx.meeting.update({ where: { id: current.id }, data: { status: "CANCELLED" } });
      if (studentPlanId) await checkService(tx, { studentPlanId, studentId, startsAt,
        endsAt: new Date(startsAt.getTime() + durationMinutes * 60_000), benefitKey: "session", quantity: 1 });
      const meeting = await tx.meeting.create({ data: {
        title: "Admission counselling", type: "CRM_COUNSELLING", studentId, counsellorId, startsAt, durationMinutes, mode,
        portalSlot: { connect: { id: slotId } },
        packageUsage: studentPlanId ? { create: { studentPlanId, benefitKey: "session", quantity: 1, actorId: user.id } } : undefined,
      }, select: { id: true } });
      await tx.auditLog.create({ data: { actorId: user.id, action: "STUDENT_APPOINTMENT_BOOKED", resourceType: "Meeting", resourceId: meeting.id } });
      return meeting;
    }, { isolationLevel: "Serializable" });
    if (result === "missing") return fail(res, 404, "Appointment unavailable.");
    if (result === "unavailable") return fail(res, 409, "This time is no longer available. Refresh the published slots.");
    res.status(201).json(result);
  }));
  router.post("/appointments/:id/cancel", route(async (req, res, user) => {
    const meetingId = id.parse(req.params.id);
    const updated = await db.$transaction(async tx => {
      const result = await tx.meeting.updateMany({
        where: { id: meetingId, student: student(user.id), type: "CRM_COUNSELLING", status: "SCHEDULED", startsAt: { gt: new Date() } },
        data: { status: "CANCELLED" },
      });
      if (result.count) await tx.auditLog.create({ data: { actorId: user.id, action: "STUDENT_APPOINTMENT_CANCELLED", resourceType: "Meeting", resourceId: meetingId } });
      return result.count;
    }, { isolationLevel: "Serializable" });
    if (!updated) return fail(res, 404, "Upcoming appointment unavailable.");
    res.sendStatus(204);
  }));

  const visibleNotification = async (userId: string): Promise<Prisma.StudentNotificationWhereInput> => ({
    student: student(userId), counsellorAssignmentId: null,
    AND: [
      { OR: [{ deadlineId: null }, { deadline: { publishedAt: { not: null } } }] },
      { OR: [{ engagementPublicationId: null }, { engagementPublicationId: { in: await visiblePublicationIds(db, userId, true) } }] },
    ],
  });
  router.get("/notifications/unread", route(async (_req, res, user) => {
    await ensureProfile(user);
    res.json({ unread: await db.studentNotification.count({ where: { ...await visibleNotification(user.id), readAt: null } }) });
  }));
  router.get("/notifications", route(async (_req, res, user) => {
    const where = await visibleNotification(user.id);
    const [items, unread] = await db.$transaction([
      db.studentNotification.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
        select: { id: true, kind: true, createdAt: true, readAt: true, deadline: { select: { title: true, authority: true, dueAt: true, sourceUrl: true } } } }),
      db.studentNotification.count({ where: { ...where, readAt: null } }),
    ]);
    res.json({ items: items.map(item => ({ ...item, id: String(item.id) })), unread });
  }));
  router.post("/notifications/read-all", route(async (_req, res, user) => {
    await db.studentNotification.updateMany({ where: { ...await visibleNotification(user.id), readAt: null }, data: { readAt: new Date() } });
    res.sendStatus(204);
  }));
  router.patch("/notifications/:id", route(async (req, res, user) => {
    const notificationId = z.string().regex(/^[1-9][0-9]{0,18}$/).transform(value => BigInt(value))
      .refine(value => value <= 9223372036854775807n).parse(req.params.id);
    const updated = await db.studentNotification.updateMany({
      where: { ...await visibleNotification(user.id), id: notificationId }, data: { readAt: new Date() },
    });
    if (!updated.count) return fail(res, 404, "Notification unavailable.");
    res.sendStatus(204);
  }));

  router.post("/guidance", route(async (req, res, user) => {
    const { phone, message } = z.object({ phone: z.string().trim().regex(/^\+?[0-9]{10,15}$/),
      message: z.string().trim().min(5).max(1000), consent: z.literal(true) }).strict().parse(req.body);
    const profile = await ensureProfile(user);
    const result = await db.$transaction(async tx => {
      const existing = await tx.lead.findFirst({ where: { convertedStudentId: profile.id, source: "STUDENT_PORTAL", status: { in: ["NEW", "CONTACTED", "QUALIFIED", "COUNSELLING"] } }, select: { id: true } });
      if (existing) return { ...existing, created: false };
      const row = await tx.lead.create({ data: { name: user.name, email: user.email, phone, message, source: "STUDENT_PORTAL", convertedStudentId: profile.id }, select: { id: true } });
      return { ...row, created: true };
    }, { isolationLevel: "Serializable" });
    res.status(result.created ? 201 : 200).json(result);
  }));
}
