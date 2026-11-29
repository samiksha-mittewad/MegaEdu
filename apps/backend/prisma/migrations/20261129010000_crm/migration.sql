ALTER TABLE "User" ADD COLUMN "staffDisabledAt" TIMESTAMP(3);
ALTER TABLE "Lead" ADD COLUMN "ownerId" TEXT REFERENCES "CounsellorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN "convertedStudentId" TEXT REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Lead_ownerId_status_idx" ON "Lead"("ownerId","status");
ALTER TABLE "Meeting" ADD COLUMN "studentId" TEXT REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN "counsellorId" TEXT REFERENCES "CounsellorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Meeting_counsellorId_startsAt_idx" ON "Meeting"("counsellorId","startsAt");
ALTER TABLE "StudentDocument" ADD COLUMN "reviewNote" TEXT;
CREATE TYPE "CrmApplicationStatus" AS ENUM ('EXPLORING','SUBMITTED','OFFERED','CONFIRMED','WITHDRAWN');
CREATE TABLE "CrmCourse" (
  "id" TEXT PRIMARY KEY, "name" TEXT NOT NULL UNIQUE, "active" BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE "CrmApplication" (
  "id" TEXT PRIMARY KEY,
  "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "collegeId" TEXT NOT NULL REFERENCES "College"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "courseId" TEXT NOT NULL REFERENCES "CrmCourse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "cycle" INT NOT NULL CHECK ("cycle" BETWEEN 2000 AND 2100),
  "status" "CrmApplicationStatus" NOT NULL DEFAULT 'EXPLORING',
  "notes" TEXT, "confirmedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CHECK (("status" = 'CONFIRMED') = ("confirmedAt" IS NOT NULL))
);
CREATE UNIQUE INDEX "CrmApplication_studentId_collegeId_courseId_cycle_key" ON "CrmApplication"("studentId","collegeId","courseId","cycle");
CREATE INDEX "CrmApplication_status_cycle_idx" ON "CrmApplication"("status","cycle");
CREATE TABLE "CrmTask" (
  "id" TEXT PRIMARY KEY,
  "leadId" TEXT NOT NULL REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "title" TEXT NOT NULL, "dueAt" TIMESTAMP(3) NOT NULL, "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CrmTask_completedAt_dueAt_idx" ON "CrmTask"("completedAt","dueAt");
CREATE INDEX "CrmTask_leadId_idx" ON "CrmTask"("leadId");
