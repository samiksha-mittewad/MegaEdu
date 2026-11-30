import type { PrismaClient } from "@prisma/client";

export function indiaDay(now: Date) {
  const local = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  const start = new Date(local + "T00:00:00+05:30");
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

export async function dailyWork(db: PrismaClient, now: Date, finance: boolean) {
  const { start, end } = indiaDay(now);
  const newLead = { status: "NEW" };
  const tasks = { completedAt: null, lead: { status: { notIn: ["CONVERTED", "LOST"] } } };
  const upcoming = { status: "SCHEDULED" as const, startsAt: { gte: now } };
  const payment = { status: "PENDING", studentPlan: { packageVersionId: { not: null } } };
  const [enquiries, students, inProgress, confirmed, due, appointments, followUps, nextMeetings, newEnquiries, pendingPayments] = await db.$transaction(async tx => {
    return [
      await tx.lead.count({ where: newLead }),
      await tx.studentProfile.count({ where: { assignments: { some: { endedAt: null, counsellor: { active: true, user: { staffDisabledAt: null } } } } } }),
      await tx.crmApplication.count({ where: { status: { in: ["EXPLORING", "SUBMITTED", "OFFERED"] } } }),
      await tx.crmApplication.count({ where: { status: "CONFIRMED" } }),
      await tx.crmTask.count({ where: { ...tasks, dueAt: { gte: start, lt: end } } }),
      await tx.meeting.count({ where: upcoming }),
      await tx.crmTask.findMany({ where: { ...tasks, dueAt: { lt: end } }, orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: 5,
        select: { id: true, title: true, dueAt: true, lead: { select: { name: true } } } }),
      await tx.meeting.findMany({ where: upcoming, orderBy: [{ startsAt: "asc" }, { id: "asc" }], take: 5,
        select: { id: true, title: true, startsAt: true } }),
      await tx.lead.findMany({ where: newLead, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 5, select: { id: true, name: true, createdAt: true } }),
      finance ? await tx.payment.count({ where: payment }) : null,
    ] as const;
  }, { isolationLevel: "RepeatableRead" });
  return { metrics: {
    "New enquiries": enquiries, "Active students": students, "Admissions in progress": inProgress, "Confirmed admissions": confirmed,
    "Follow-ups due today": due, "Upcoming appointments": appointments,
    ...(pendingPayments === null ? {} : { "Consultancy payments to verify": pendingPayments }),
  }, queue: { followUps, nextMeetings, newEnquiries } };
}
