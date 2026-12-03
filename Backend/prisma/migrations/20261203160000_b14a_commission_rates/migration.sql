-- Hand-written B14a migration (Ari A1, A2): broker commission rates, lead
-- origin, the automatic broker commission's copied terms, and the permanent
-- commission history. Nothing is backfilled: trips booked before B14a keep a
-- null lead origin ("Not set") and no automatic commission.

-- CreateEnum
CREATE TYPE "LeadOrigin" AS ENUM ('BROKER', 'TRIBECA');

CREATE TYPE "CommissionChangeKind" AS ENUM ('RATE', 'OVERRIDE', 'LEAD_ORIGIN');

-- AlterTable
ALTER TABLE "commissions" ADD COLUMN     "leadOrigin" "LeadOrigin",
ADD COLUMN     "managementFeePercent" DECIMAL(5,2),
ADD COLUMN     "overridden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rateId" UUID;

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "leadOrigin" "LeadOrigin";

-- CreateTable
CREATE TABLE "broker_commission_rates" (
    "id" UUID NOT NULL,
    "brokerId" UUID NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "ownLeadPercent" DECIMAL(5,2) NOT NULL,
    "tribecaLeadPercent" DECIMAL(5,2) NOT NULL,
    "managementFeePercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "reason" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" UUID,

    CONSTRAINT "broker_commission_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_changes" (
    "id" UUID NOT NULL,
    "kind" "CommissionChangeKind" NOT NULL,
    "brokerId" UUID,
    "tripId" UUID,
    "commissionId" UUID,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" UUID,

    CONSTRAINT "commission_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "broker_commission_rates_brokerId_effectiveFrom_createdAt_idx" ON "broker_commission_rates"("brokerId", "effectiveFrom" DESC, "createdAt" DESC);

-- CreateIndex
CREATE INDEX "commission_changes_brokerId_createdAt_idx" ON "commission_changes"("brokerId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "commission_changes_tripId_createdAt_idx" ON "commission_changes"("tripId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "commission_changes_createdAt_idx" ON "commission_changes"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "commissions_rateId_idx" ON "commissions"("rateId");

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_rateId_fkey" FOREIGN KEY ("rateId") REFERENCES "broker_commission_rates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "broker_commission_rates" ADD CONSTRAINT "broker_commission_rates_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "broker_commission_rates" ADD CONSTRAINT "broker_commission_rates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_changes" ADD CONSTRAINT "commission_changes_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_changes" ADD CONSTRAINT "commission_changes_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_changes" ADD CONSTRAINT "commission_changes_commissionId_fkey" FOREIGN KEY ("commissionId") REFERENCES "commissions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_changes" ADD CONSTRAINT "commission_changes_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Each percent is 0–100. The API checks it first; this is the backstop.
ALTER TABLE "broker_commission_rates"
  ADD CONSTRAINT "broker_commission_rates_own_lead_percent" CHECK ("ownLeadPercent" BETWEEN 0 AND 100),
  ADD CONSTRAINT "broker_commission_rates_tribeca_lead_percent" CHECK ("tribecaLeadPercent" BETWEEN 0 AND 100),
  ADD CONSTRAINT "broker_commission_rates_management_fee_percent" CHECK ("managementFeePercent" BETWEEN 0 AND 100);
ALTER TABLE "commissions"
  ADD CONSTRAINT "commissions_management_fee_percent" CHECK ("managementFeePercent" IS NULL OR "managementFeePercent" BETWEEN 0 AND 100);

-- Commissions · Set rates & overrides (A1: "restrict commission changes to
-- Admin"). It takes over changing a broker commission's terms, which
-- Commissions · Raise commissions allowed until now, so everyone whose stored
-- set holds CREATE gains EDIT and nobody silently loses a power (AGENTS'
-- grant rule). Only an Admin can hold either (locked for every other role;
-- Super Admin stores nothing). A null set reads as the role's defaults, which
-- include it. Idempotent.
UPDATE "users"
SET "permissions" = jsonb_set("permissions", '{COMMISSIONS}', ("permissions"->'COMMISSIONS') || '["EDIT"]'::jsonb)
WHERE "role" = 'ADMIN'
  AND "permissions" IS NOT NULL
  AND jsonb_typeof("permissions"->'COMMISSIONS') = 'array'
  AND ("permissions"->'COMMISSIONS') ? 'CREATE'
  AND NOT (("permissions"->'COMMISSIONS') ? 'EDIT');
