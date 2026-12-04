-- B15a: overhead claims and their immutable history. No grants to stored sets.
CREATE TYPE "ReimbursementCategory" AS ENUM ('CLIENT_MEETING','MARKETING','ENTERTAINMENT','NETWORKING','OTHER');
CREATE TYPE "ReimbursementStatus" AS ENUM ('PENDING','INFO_REQUESTED','APPROVED','DECLINED','PAID');
ALTER TYPE "NotificationKind" ADD VALUE 'REIMBURSEMENT_SUBMITTED';
ALTER TYPE "NotificationKind" ADD VALUE 'REIMBURSEMENT_DECIDED';
ALTER TYPE "NotificationKind" ADD VALUE 'REIMBURSEMENT_PAID';
CREATE TABLE "reimbursements" (
 "id" UUID PRIMARY KEY,
 "reference" SERIAL NOT NULL,
 "agentId" UUID NOT NULL,
 "expenseDate" DATE NOT NULL,
 "category" "ReimbursementCategory" NOT NULL,
 "categoryOther" VARCHAR(100),
 "amount" DECIMAL(12,2) NOT NULL,
 "description" VARCHAR(500) NOT NULL,
 "businessPurpose" VARCHAR(500) NOT NULL,
 "receiptUploadId" UUID NOT NULL,
 "referralId" UUID,
 "status" "ReimbursementStatus" NOT NULL DEFAULT 'PENDING',
 "approvedAmount" DECIMAL(12,2),
 "decidedAt" TIMESTAMPTZ(3), "decidedById" UUID,
 "paidAt" DATE, "paidById" UUID, "method" "PaymentMethod", "paymentReference" VARCHAR(100),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "createdById" UUID,
 "updatedAt" TIMESTAMP(3) NOT NULL, "updatedById" UUID,
 "deletedAt" TIMESTAMP(3), "deletedById" UUID, "restoredAt" TIMESTAMP(3), "restoredById" UUID,
 CONSTRAINT "reimbursements_category_other" CHECK (("category" = 'OTHER' AND NULLIF(BTRIM("categoryOther"),'') IS NOT NULL) OR ("category" <> 'OTHER' AND "categoryOther" IS NULL)),
 CONSTRAINT "reimbursements_positive_amount" CHECK ("amount" > 0),
 CONSTRAINT "reimbursements_approved_amount" CHECK ("approvedAmount" IS NULL OR ("approvedAmount" > 0 AND "approvedAmount" <= "amount"))
);
ALTER SEQUENCE "reimbursements_reference_seq" RESTART WITH 1001;
CREATE UNIQUE INDEX "reimbursements_reference_key" ON "reimbursements"("reference");
CREATE INDEX "reimbursements_agentId_status_deletedAt_idx" ON "reimbursements"("agentId","status","deletedAt");
CREATE INDEX "reimbursements_status_deletedAt_idx" ON "reimbursements"("status","deletedAt");
CREATE INDEX "reimbursements_paidAt_idx" ON "reimbursements"("paidAt");
CREATE TABLE "reimbursement_events" (
 "id" UUID PRIMARY KEY, "reimbursementId" UUID NOT NULL,
 "fromStatus" "ReimbursementStatus", "toStatus" "ReimbursementStatus" NOT NULL,
 "note" VARCHAR(1000), "amount" DECIMAL(12,2),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "createdById" UUID
);
CREATE INDEX "reimbursement_events_reimbursementId_createdAt_idx" ON "reimbursement_events"("reimbursementId","createdAt");
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_receiptUploadId_fkey" FOREIGN KEY ("receiptUploadId") REFERENCES "uploads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_referralId_fkey" FOREIGN KEY ("referralId") REFERENCES "referrals"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_restoredById_fkey" FOREIGN KEY ("restoredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reimbursement_events" ADD CONSTRAINT "reimbursement_events_reimbursementId_fkey" FOREIGN KEY ("reimbursementId") REFERENCES "reimbursements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reimbursement_events" ADD CONSTRAINT "reimbursement_events_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
