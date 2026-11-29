ALTER TABLE "Community" ADD COLUMN "guidelines" TEXT, ADD COLUMN "category" TEXT,
 ADD COLUMN "discovery" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "admissionYear" INTEGER, ADD COLUMN "requiredPlanId" TEXT;
ALTER TABLE "CommunityPost" ADD COLUMN "moderationState" TEXT, ADD COLUMN "requestKey" TEXT, ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'DISCUSSION';
CREATE UNIQUE INDEX "CommunityPost_requestKey_key" ON "CommunityPost"("requestKey");
ALTER TABLE "StudentProfile" ADD COLUMN "optionalEngagement" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StudentResource" ADD COLUMN "membersOnly" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "CommunityMembership" (
 "id" TEXT PRIMARY KEY, "communityId" TEXT NOT NULL REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE, "state" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "CommunityMembership_communityId_studentId_key" ON "CommunityMembership"("communityId","studentId");
CREATE INDEX "CommunityMembership_studentId_state_idx" ON "CommunityMembership"("studentId","state");
CREATE TABLE "CommunityComment" (
 "id" TEXT PRIMARY KEY, "postId" TEXT NOT NULL REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "authorId" TEXT NOT NULL, "role" TEXT NOT NULL, "body" TEXT NOT NULL, "state" TEXT NOT NULL DEFAULT 'PENDING',
 "parentId" TEXT REFERENCES "CommunityComment"("id") ON DELETE SET NULL ON UPDATE CASCADE, "accepted" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CommunityComment_postId_createdAt_idx" ON "CommunityComment"("postId","createdAt");
CREATE TABLE "CommunityReport" (
 "id" TEXT PRIMARY KEY, "postId" TEXT NOT NULL REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "commentId" TEXT REFERENCES "CommunityComment"("id") ON DELETE CASCADE ON UPDATE CASCADE, "reporterId" TEXT NOT NULL,
 "reason" TEXT NOT NULL, "state" TEXT NOT NULL DEFAULT 'OPEN', "fingerprint" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "CommunityReport_fingerprint_key" ON "CommunityReport"("fingerprint");
CREATE INDEX "CommunityReport_state_createdAt_idx" ON "CommunityReport"("state","createdAt");
CREATE TABLE "EngagementMessage" (
 "id" TEXT PRIMARY KEY, "assignmentId" TEXT NOT NULL REFERENCES "CounsellorAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "resourceId" TEXT REFERENCES "StudentResource"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "requestKey" TEXT NOT NULL, "kind" TEXT NOT NULL DEFAULT 'MESSAGE', "fromStudent" BOOLEAN NOT NULL, "body" TEXT NOT NULL,
 "subject" TEXT, "replyToId" TEXT REFERENCES "EngagementMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "readAt" TIMESTAMP(3), "resolvedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "EngagementMessage_requestKey_key" ON "EngagementMessage"("requestKey");
CREATE INDEX "EngagementMessage_assignmentId_createdAt_idx" ON "EngagementMessage"("assignmentId","createdAt");

CREATE TABLE "EngagementPublication" (
 "id" TEXT PRIMARY KEY, "kind" TEXT NOT NULL, "title" TEXT NOT NULL, "body" TEXT NOT NULL, "category" TEXT, "sourceUrl" TEXT,
 "communityId" TEXT REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "exam" TEXT, "admissionYear" INTEGER,
 "packageId" TEXT, "publishAt" TIMESTAMP(3) NOT NULL, "expiresAt" TIMESTAMP(3), "withdrawnAt" TIMESTAMP(3),
 "important" BOOLEAN NOT NULL DEFAULT false, "startsAt" TIMESTAMP(3), "endsAt" TIMESTAMP(3), "closesAt" TIMESTAMP(3),
 "capacity" INTEGER, "venue" TEXT, "meetingUrl" TEXT
);
CREATE INDEX "EngagementPublication_kind_publishAt_idx" ON "EngagementPublication"("kind","publishAt");
ALTER TABLE "StudentNotification" ADD COLUMN "engagementPublicationId" TEXT REFERENCES "EngagementPublication"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "StudentNotification_studentId_engagementPublicationId_key" ON "StudentNotification"("studentId","engagementPublicationId");
CREATE TABLE "EventRegistration" (
 "publicationId" TEXT NOT NULL REFERENCES "EngagementPublication"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE, "cancelledAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("publicationId","studentId")
);
CREATE INDEX "EventRegistration_studentId_idx" ON "EventRegistration"("studentId");
CREATE TABLE "ResourceBookmark" (
 "resourceId" TEXT NOT NULL REFERENCES "StudentResource"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("resourceId","studentId")
);
CREATE INDEX "ResourceBookmark_studentId_idx" ON "ResourceBookmark"("studentId");
CREATE TABLE "HelpTicket" (
 "id" TEXT PRIMARY KEY, "studentId" TEXT NOT NULL REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "category" TEXT NOT NULL, "subject" TEXT NOT NULL, "state" TEXT NOT NULL DEFAULT 'OPEN', "priority" TEXT NOT NULL DEFAULT 'NORMAL',
 "assignedToId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, "resolvedAt" TIMESTAMP(3)
);
CREATE INDEX "HelpTicket_studentId_updatedAt_idx" ON "HelpTicket"("studentId","updatedAt");
CREATE INDEX "HelpTicket_state_updatedAt_idx" ON "HelpTicket"("state","updatedAt");
CREATE TABLE "HelpReply" (
 "id" TEXT PRIMARY KEY, "ticketId" TEXT NOT NULL REFERENCES "HelpTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "fromStudent" BOOLEAN NOT NULL, "internal" BOOLEAN NOT NULL DEFAULT false, "body" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "HelpReply_ticketId_createdAt_idx" ON "HelpReply"("ticketId","createdAt");
