CREATE TABLE "CounsellorAssignment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "counsellorId" TEXT NOT NULL REFERENCES "CounsellorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3)
);
CREATE INDEX "CounsellorAssignment_counsellorId_endedAt_idx" ON "CounsellorAssignment"("counsellorId", "endedAt");
CREATE INDEX "CounsellorAssignment_studentId_endedAt_idx" ON "CounsellorAssignment"("studentId", "endedAt");
