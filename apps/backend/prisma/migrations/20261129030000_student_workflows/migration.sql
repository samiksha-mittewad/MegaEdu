CREATE TABLE "StudentDocumentRequirement" (
  "id" TEXT PRIMARY KEY,
  "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "instructions" TEXT NOT NULL,
  "dueAt" TIMESTAMP(3),
  "withdrawnAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "StudentDocumentRequirement_studentId_createdAt_idx" ON "StudentDocumentRequirement"("studentId", "createdAt");
ALTER TABLE "StudentDocument"
  ADD COLUMN "requirementId" TEXT REFERENCES "StudentDocumentRequirement"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD COLUMN "replacesId" TEXT REFERENCES "StudentDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "StudentDocument_requirementId_idx" ON "StudentDocument"("requirementId");
CREATE UNIQUE INDEX "StudentDocument_replacesId_key" ON "StudentDocument"("replacesId");

ALTER TABLE "StudentChoiceList" ADD COLUMN "sharedAssignmentId" TEXT
  REFERENCES "CounsellorAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "StudentChoiceList_sharedAssignmentId_idx" ON "StudentChoiceList"("sharedAssignmentId");

CREATE TABLE "StudentResource" (
  "id" TEXT PRIMARY KEY,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "StudentResource_approvedAt_title_idx" ON "StudentResource"("approvedAt", "title");

CREATE TABLE "StudentOfficialDeadline" (
  "id" TEXT PRIMARY KEY,
  "title" TEXT NOT NULL,
  "authority" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "publishedAt" TIMESTAMP(3)
);
CREATE INDEX "StudentOfficialDeadline_publishedAt_dueAt_idx" ON "StudentOfficialDeadline"("publishedAt", "dueAt");
ALTER TABLE "StudentNotification" ADD COLUMN "deadlineId" TEXT REFERENCES "StudentOfficialDeadline"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "StudentNotification_studentId_deadlineId_key" ON "StudentNotification"("studentId", "deadlineId");
