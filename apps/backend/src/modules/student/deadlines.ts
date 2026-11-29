import { deliverEngagementNotices } from "../engagement/publication.js";
import type { PrismaClient } from "@prisma/client";

const reminderWindow = 7 * 86_400_000;

export function deliverOfficialDeadlineReminders(db: PrismaClient, now = new Date()) {
  const windowEnd = new Date(now.getTime() + reminderWindow);
  return db.$executeRaw`
    INSERT INTO "StudentNotification" ("studentId", "deadlineId", "kind")
    SELECT profile.id, deadline.id, 'OFFICIAL_DEADLINE'
    FROM "StudentOfficialDeadline" AS deadline
    CROSS JOIN "StudentProfile" AS profile
    JOIN "User" AS account ON account.id = profile."userId"
    WHERE deadline."publishedAt" IS NOT NULL AND deadline."dueAt" > ${now}
      AND deadline."dueAt" <= ${windowEnd} AND account.role = 'STUDENT' AND account."emailVerified"
    ON CONFLICT ("studentId", "deadlineId") DO NOTHING
  `;
}

export function startDeadlineReminders(db: PrismaClient) {
  let pending: Promise<void> | undefined;
  const tick = () => {
    if (pending) return;
    pending = Promise.allSettled([deliverOfficialDeadlineReminders(db), deliverEngagementNotices(db)])
      .then(results => {
        if (results.some(result => result.status === "rejected")) console.error("Notification delivery failed. The next run will retry.");
      })
      .finally(() => { pending = undefined; });
  };
  tick();
  const timer = setInterval(tick, 60_000);
  timer.unref();
  return () => { clearInterval(timer); return pending; };
}
