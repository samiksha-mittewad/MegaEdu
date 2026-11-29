ALTER TABLE "Lead"
  ADD COLUMN "websiteEntryPoint" TEXT,
  ADD COLUMN "websiteConsentAt" TIMESTAMP(3),
  ADD COLUMN "websiteRequestId" TEXT;
CREATE UNIQUE INDEX "Lead_websiteRequestId_key" ON "Lead"("websiteRequestId");
CREATE INDEX "Lead_email_createdAt_idx" ON "Lead"("email", "createdAt");
