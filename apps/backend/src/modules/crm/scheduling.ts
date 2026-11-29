import type { Prisma } from "@prisma/client";

export const activeCounsellor = { active: true, user: { role: "COUNSELLOR", staffDisabledAt: null } } as const;

export async function hasMeetingConflict(tx: Prisma.TransactionClient, input: {
  studentId: string; counsellorId: string; startsAt: Date; durationMinutes: number; meetingId?: string;
}) {
  const ends = new Date(input.startsAt.getTime() + input.durationMinutes * 60_000);
  const candidates = await tx.meeting.findMany({
    where: { id: input.meetingId ? { not: input.meetingId } : undefined, status: "SCHEDULED", startsAt: { lt: ends },
      OR: [{ counsellorId: input.counsellorId }, { studentId: input.studentId }] },
    select: { startsAt: true, durationMinutes: true },
  });
  return candidates.some(item => item.startsAt.getTime() + item.durationMinutes * 60_000 > input.startsAt.getTime());
}
