ALTER TABLE "StudentProfile" ADD COLUMN "portalDraft" JSONB,
ADD COLUMN "onboardingCompletedAt" TIMESTAMP(3);
ALTER TABLE "SavedCollege" ADD COLUMN "label" TEXT, ADD COLUMN "notes" TEXT;

CREATE TABLE "StudentReminder" (
  "id" TEXT PRIMARY KEY,
  "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "StudentReminder_studentId_startsAt_idx" ON "StudentReminder"("studentId", "startsAt");

CREATE TABLE "StudentChoiceList" (
  "id" TEXT PRIMARY KEY,
  "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL
);
CREATE INDEX "StudentChoiceList_studentId_idx" ON "StudentChoiceList"("studentId");

CREATE TABLE "StudentChoice" (
  "listId" TEXT NOT NULL REFERENCES "StudentChoiceList"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "collegeId" TEXT NOT NULL REFERENCES "College"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "position" INTEGER NOT NULL,
  "course" TEXT,
  "notes" TEXT,
  PRIMARY KEY ("listId", "position")
);

CREATE TABLE "StudentNotification" (
  "id" BIGSERIAL PRIMARY KEY,
  "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3)
);
CREATE INDEX "StudentNotification_studentId_createdAt_idx" ON "StudentNotification"("studentId", "createdAt");

CREATE FUNCTION "notify_student_portal"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE notification_kind TEXT;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'CrmApplication' THEN
      IF TG_OP = 'INSERT' THEN notification_kind := 'APPLICATION_CREATED';
      ELSIF OLD.status IS DISTINCT FROM NEW.status THEN notification_kind := 'APPLICATION_UPDATED';
      END IF;
    WHEN 'Meeting' THEN
      IF NEW.type = 'CRM_COUNSELLING' THEN
        IF TG_OP = 'INSERT' THEN notification_kind := 'APPOINTMENT_CREATED';
        ELSIF OLD.status IS DISTINCT FROM NEW.status OR OLD."startsAt" IS DISTINCT FROM NEW."startsAt"
          THEN notification_kind := 'APPOINTMENT_UPDATED';
        END IF;
      END IF;
    WHEN 'StudentDocument' THEN
      IF OLD.status IS DISTINCT FROM NEW.status THEN notification_kind := 'DOCUMENT_UPDATED'; END IF;
    WHEN 'CounsellorAssignment' THEN notification_kind := 'COUNSELLOR_ASSIGNED';
    ELSE NULL;
  END CASE;
  IF notification_kind IS NOT NULL AND NEW."studentId" IS NOT NULL THEN
    INSERT INTO "StudentNotification" ("studentId", "kind") VALUES (NEW."studentId", notification_kind);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "portal_application_updates" AFTER INSERT OR UPDATE OF status ON "CrmApplication"
FOR EACH ROW EXECUTE FUNCTION "notify_student_portal"();
CREATE TRIGGER "portal_meeting_updates" AFTER INSERT OR UPDATE OF status, "startsAt" ON "Meeting"
FOR EACH ROW EXECUTE FUNCTION "notify_student_portal"();
CREATE TRIGGER "portal_document_updates" AFTER UPDATE OF status ON "StudentDocument"
FOR EACH ROW EXECUTE FUNCTION "notify_student_portal"();
CREATE TRIGGER "portal_assignment_updates" AFTER INSERT ON "CounsellorAssignment"
FOR EACH ROW WHEN (NEW."endedAt" IS NULL) EXECUTE FUNCTION "notify_student_portal"();

CREATE TABLE "StudentAppointmentSlot" (
  "id" TEXT PRIMARY KEY,
  "counsellorId" TEXT NOT NULL REFERENCES "CounsellorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "durationMinutes" INTEGER NOT NULL CHECK ("durationMinutes" BETWEEN 10 AND 180),
  "mode" TEXT NOT NULL CHECK ("mode" IN ('IN_PERSON', 'PHONE', 'ONLINE')),
  "meetingId" TEXT REFERENCES "Meeting"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StudentAppointmentSlot_meetingId_key" ON "StudentAppointmentSlot"("meetingId");
CREATE UNIQUE INDEX "StudentAppointmentSlot_counsellorId_startsAt_key" ON "StudentAppointmentSlot"("counsellorId", "startsAt");
CREATE INDEX "StudentAppointmentSlot_startsAt_idx" ON "StudentAppointmentSlot"("startsAt");
