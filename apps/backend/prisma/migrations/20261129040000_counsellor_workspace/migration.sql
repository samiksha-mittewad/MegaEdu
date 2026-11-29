CREATE TYPE "CounsellingEntryKind" AS ENUM ('NOTE', 'SESSION', 'PLAN', 'TASK', 'RECOMMENDATION', 'PREFERENCE_PROPOSAL');
CREATE TABLE "CounsellingEntry" (
  "id" TEXT PRIMARY KEY,
  "kind" "CounsellingEntryKind" NOT NULL,
  "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "assignmentId" TEXT REFERENCES "CounsellorAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "meetingId" TEXT REFERENCES "Meeting"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "collegeId" TEXT REFERENCES "College"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "choiceListId" TEXT REFERENCES "StudentChoiceList"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "parentId" TEXT REFERENCES "CounsellingEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "details" JSONB,
  "visible" BOOLEAN NOT NULL DEFAULT false,
  "studentOwned" BOOLEAN NOT NULL DEFAULT false,
  "priority" TEXT NOT NULL DEFAULT 'NORMAL',
  "dueAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "response" TEXT,
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CHECK (NOT "studentOwned" OR ("kind" = 'TASK' AND "visible")),
  CHECK ("priority" IN ('LOW','NORMAL','HIGH'))
);
CREATE INDEX "CounsellingEntry_studentId_kind_createdAt_idx" ON "CounsellingEntry"("studentId", "kind", "createdAt");
CREATE INDEX "CounsellingEntry_assignmentId_kind_dueAt_idx" ON "CounsellingEntry"("assignmentId", "kind", "dueAt");
CREATE INDEX "CounsellingEntry_parentId_idx" ON "CounsellingEntry"("parentId");
ALTER TABLE "StudentDocument" ADD COLUMN "studentFeedback" TEXT;

ALTER TABLE "StudentNotification" ADD COLUMN "counsellorAssignmentId" TEXT
  REFERENCES "CounsellorAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "StudentNotification_counsellorAssignmentId_readAt_idx" ON "StudentNotification"("counsellorAssignmentId", "readAt");

CREATE FUNCTION "notify_counsellor_workspace"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  event_kind TEXT;
BEGIN
  IF TG_TABLE_NAME = 'CounsellorAssignment' THEN
    INSERT INTO "StudentNotification" ("studentId", "counsellorAssignmentId", "kind")
    VALUES (NEW."studentId", NEW.id, 'CASE_ASSIGNED');
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'CounsellingEntry' THEN
    IF OLD.response IS DISTINCT FROM NEW.response THEN event_kind := 'GUIDANCE_RESPONSE';
    ELSIF NEW."studentOwned" AND OLD."completedAt" IS NULL AND NEW."completedAt" IS NOT NULL
      THEN event_kind := 'STUDENT_TASK_COMPLETED';
    END IF;
    IF event_kind IS NOT NULL AND NEW."assignmentId" IS NOT NULL THEN
      INSERT INTO "StudentNotification" ("studentId", "counsellorAssignmentId", "kind")
      VALUES (NEW."studentId", NEW."assignmentId", event_kind);
    END IF;
    RETURN NEW;
  END IF;

  CASE TG_TABLE_NAME
    WHEN 'StudentDocument' THEN event_kind := 'STUDENT_DOCUMENT_UPLOADED';
    WHEN 'CrmApplication' THEN
      IF OLD.status IS DISTINCT FROM NEW.status THEN event_kind := 'CASE_APPLICATION_UPDATED'; END IF;
    WHEN 'Meeting' THEN
      IF NEW.type = 'CRM_COUNSELLING' THEN
        IF TG_OP = 'INSERT' THEN event_kind := 'CASE_APPOINTMENT_BOOKED';
        ELSIF OLD.status IS DISTINCT FROM NEW.status OR OLD."startsAt" IS DISTINCT FROM NEW."startsAt"
          THEN event_kind := 'CASE_APPOINTMENT_UPDATED';
        END IF;
      END IF;
    ELSE NULL;
  END CASE;
  IF event_kind IS NOT NULL AND NEW."studentId" IS NOT NULL THEN
    IF TG_TABLE_NAME = 'Meeting' THEN
      INSERT INTO "StudentNotification" ("studentId", "counsellorAssignmentId", "kind")
      SELECT NEW."studentId", assignment.id, event_kind
      FROM "CounsellorAssignment" assignment
      WHERE assignment."studentId" = NEW."studentId" AND assignment."counsellorId" = NEW."counsellorId" AND assignment."endedAt" IS NULL;
    ELSE
      INSERT INTO "StudentNotification" ("studentId", "counsellorAssignmentId", "kind")
      SELECT NEW."studentId", assignment.id, event_kind
      FROM "CounsellorAssignment" assignment
      WHERE assignment."studentId" = NEW."studentId" AND assignment."endedAt" IS NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "workspace_new_assignment" AFTER INSERT ON "CounsellorAssignment"
FOR EACH ROW WHEN (NEW."endedAt" IS NULL) EXECUTE FUNCTION "notify_counsellor_workspace"();
CREATE TRIGGER "workspace_document_uploaded" AFTER INSERT ON "StudentDocument"
FOR EACH ROW WHEN (NEW.status = 'UPLOADED') EXECUTE FUNCTION "notify_counsellor_workspace"();
CREATE TRIGGER "workspace_application_updated" AFTER UPDATE OF status ON "CrmApplication"
FOR EACH ROW EXECUTE FUNCTION "notify_counsellor_workspace"();
CREATE TRIGGER "workspace_appointment_updated" AFTER INSERT OR UPDATE OF status, "startsAt" ON "Meeting"
FOR EACH ROW EXECUTE FUNCTION "notify_counsellor_workspace"();
CREATE TRIGGER "workspace_guidance_response" AFTER UPDATE OF response, "completedAt" ON "CounsellingEntry"
FOR EACH ROW EXECUTE FUNCTION "notify_counsellor_workspace"();
