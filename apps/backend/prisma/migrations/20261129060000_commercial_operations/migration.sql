ALTER TABLE "CounsellingPlan" ADD COLUMN "commercialDraft" JSONB;
CREATE TABLE "PackageVersion" (
  "id" TEXT PRIMARY KEY, "planId" TEXT NOT NULL REFERENCES "CounsellingPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "version" INTEGER NOT NULL CHECK ("version" > 0), "snapshot" JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PackageVersion_planId_version_key" ON "PackageVersion"("planId", "version");
ALTER TABLE "StudentPlan" ADD COLUMN "packageVersionId" TEXT REFERENCES "PackageVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "agreement" JSONB, ADD COLUMN "enrolmentStatus" TEXT NOT NULL DEFAULT 'PENDING', ADD COLUMN "enrolmentKey" TEXT;
ALTER TABLE "StudentPlan" ADD CONSTRAINT "StudentPlan_commercial_status_check" CHECK ("enrolmentStatus" IN ('PENDING','ACTIVE','PAUSED','COMPLETED','CANCELLED'));
CREATE UNIQUE INDEX "StudentPlan_enrolmentKey_key" ON "StudentPlan"("enrolmentKey");
ALTER TABLE "Payment" ADD COLUMN "verifiedBy" TEXT, ADD COLUMN "recordedBy" TEXT, ADD COLUMN "verifiedAt" TIMESTAMP(3),
  ADD COLUMN "receiptNumber" BIGINT, ADD COLUMN "providerReference" TEXT, ADD COLUMN "requestKey" TEXT;
CREATE UNIQUE INDEX "Payment_receiptNumber_key" ON "Payment"("receiptNumber");
CREATE UNIQUE INDEX "Payment_providerReference_key" ON "Payment"("providerReference");
CREATE UNIQUE INDEX "Payment_requestKey_key" ON "Payment"("requestKey");
CREATE SEQUENCE "CommercialReceiptNumber";
CREATE TABLE "PlanInstalment" (
  "id" TEXT PRIMARY KEY, "studentPlanId" TEXT NOT NULL REFERENCES "StudentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "position" INTEGER NOT NULL, "amountPaise" INTEGER NOT NULL CHECK ("amountPaise" > 0), "dueAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "PlanInstalment_studentPlanId_position_key" ON "PlanInstalment"("studentPlanId","position");
CREATE TABLE "PlanRefund" (
  "id" TEXT PRIMARY KEY, "paymentId" TEXT NOT NULL REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amountPaise" INTEGER NOT NULL CHECK ("amountPaise" > 0), "reason" TEXT NOT NULL, "actorId" TEXT NOT NULL, "requestKey" TEXT NOT NULL,
  "reference" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PlanRefund_reference_key" ON "PlanRefund"("reference");
CREATE UNIQUE INDEX "PlanRefund_requestKey_key" ON "PlanRefund"("requestKey");
CREATE INDEX "PlanRefund_paymentId_idx" ON "PlanRefund"("paymentId");
CREATE TABLE "PaymentAllocation" (
  "id" TEXT PRIMARY KEY, "paymentId" TEXT NOT NULL REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "instalmentId" TEXT NOT NULL REFERENCES "PlanInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "refundId" TEXT REFERENCES "PlanRefund"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "amountPaise" INTEGER NOT NULL,
  CHECK (("refundId" IS NULL AND "amountPaise" > 0) OR ("refundId" IS NOT NULL AND "amountPaise" < 0))
);
CREATE INDEX "PaymentAllocation_instalmentId_idx" ON "PaymentAllocation"("instalmentId");
CREATE INDEX "PaymentAllocation_paymentId_idx" ON "PaymentAllocation"("paymentId");
CREATE TABLE "PlanUsage" (
  "id" TEXT PRIMARY KEY, "studentPlanId" TEXT NOT NULL REFERENCES "StudentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "benefitKey" TEXT NOT NULL, "meetingId" TEXT REFERENCES "Meeting"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "actorId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0), "requestKey" TEXT, "reversedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PlanUsage_meetingId_key" ON "PlanUsage"("meetingId");
CREATE UNIQUE INDEX "PlanUsage_requestKey_key" ON "PlanUsage"("requestKey");
CREATE INDEX "PlanUsage_studentPlanId_benefitKey_idx" ON "PlanUsage"("studentPlanId","benefitKey");
CREATE TABLE "PlanAmendment" (
  "id" TEXT PRIMARY KEY, "studentPlanId" TEXT NOT NULL REFERENCES "StudentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "actorId" TEXT NOT NULL, "requestKey" TEXT NOT NULL, "description" TEXT NOT NULL, "extraSessions" INTEGER NOT NULL DEFAULT 0 CHECK ("extraSessions" >= 0),
  "previousExpiry" TIMESTAMP(3), "newExpiry" TIMESTAMP(3), "addedPaise" INTEGER NOT NULL DEFAULT 0 CHECK ("addedPaise" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PlanAmendment_requestKey_key" ON "PlanAmendment"("requestKey");
CREATE INDEX "PlanAmendment_studentPlanId_idx" ON "PlanAmendment"("studentPlanId");

CREATE TABLE "PlanCredit" (
  "id" TEXT PRIMARY KEY, "studentPlanId" TEXT NOT NULL REFERENCES "StudentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('CREDIT','WRITE_OFF')), "amountPaise" INTEGER NOT NULL CHECK ("amountPaise" > 0),
  "reason" TEXT NOT NULL, "actorId" TEXT NOT NULL, "requestKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PlanCredit_requestKey_key" ON "PlanCredit"("requestKey");
CREATE INDEX "PlanCredit_studentPlanId_idx" ON "PlanCredit"("studentPlanId");
CREATE TABLE "PlanCreditAllocation" (
  "creditId" TEXT NOT NULL REFERENCES "PlanCredit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "instalmentId" TEXT NOT NULL REFERENCES "PlanInstalment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amountPaise" INTEGER NOT NULL CHECK ("amountPaise" > 0),
  PRIMARY KEY ("creditId","instalmentId")
);
CREATE INDEX "PlanCreditAllocation_instalmentId_idx" ON "PlanCreditAllocation"("instalmentId");
