-- Feedback B12a. Hand-written; no data backfill and no permission grant migration (new power).
ALTER TYPE "UserRole" ADD VALUE 'ACCOUNTANT';
ALTER TYPE "NotificationKind" ADD VALUE 'FET_DUE_SOON';
ALTER TYPE "NotificationKind" ADD VALUE 'FET_DUE';
ALTER TYPE "NotificationKind" ADD VALUE 'FET_OVERDUE';
ALTER TABLE "trips" ADD COLUMN "fetIncluded" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "quotes" ADD COLUMN "fetIncluded" BOOLEAN NOT NULL DEFAULT false;
-- "Apply FET by default" is superseded by the itinerary (Q2): nothing reads it.
ALTER TABLE "company_settings" DROP COLUMN "applyFetByDefault";
ALTER TABLE "company_settings" ADD COLUMN "fetDueDays" INTEGER NOT NULL DEFAULT 14, ADD COLUMN "fetWarningDays" INTEGER NOT NULL DEFAULT 3, ADD COLUMN "fetReminders" BOOLEAN NOT NULL DEFAULT true;
CREATE TYPE "FetAdjustmentKind" AS ENUM ('AMOUNT', 'REFUND', 'PAYMENT_DATE', 'EXEMPT', 'REOPEN', 'NOTE');
CREATE TABLE "fet_irs_payments" (
  "id" UUID NOT NULL,
  "paidAt" DATE NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "reference" VARCHAR(100),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" UUID,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedById" UUID,
  "deletedAt" TIMESTAMP(3),
  "deletedById" UUID,
  "restoredAt" TIMESTAMP(3),
  "restoredById" UUID,
  CONSTRAINT "fet_irs_payments_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "fet_irs_payments" ADD CONSTRAINT "fet_irs_payments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_irs_payments" ADD CONSTRAINT "fet_irs_payments_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_irs_payments" ADD CONSTRAINT "fet_irs_payments_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_irs_payments" ADD CONSTRAINT "fet_irs_payments_restoredById_fkey" FOREIGN KEY ("restoredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE TABLE "fet_entries" (
  "id" UUID NOT NULL,
  "paymentId" UUID NOT NULL,
  "invoiceId" UUID NOT NULL,
  "tripId" UUID,
  "clientId" UUID NOT NULL,
  "paidAt" DATE NOT NULL,
  "dueDate" DATE NOT NULL,
  "paymentAmount" DECIMAL(12,2) NOT NULL,
  "taxableAmount" DECIMAL(12,2) NOT NULL,
  "fetAmount" DECIMAL(12,2) NOT NULL,
  "fetRate" DECIMAL(6,5) NOT NULL,
  "exempt" BOOLEAN NOT NULL DEFAULT false,
  "exemptReason" VARCHAR(300),
  "reportedAt" TIMESTAMPTZ,
  "reportedById" UUID,
  "irsPaymentId" UUID,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" UUID,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedById" UUID,
  "deletedAt" TIMESTAMP(3),
  "deletedById" UUID,
  "restoredAt" TIMESTAMP(3),
  "restoredById" UUID,
  CONSTRAINT "fet_entries_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "invoice_payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_irsPaymentId_fkey" FOREIGN KEY ("irsPaymentId") REFERENCES "fet_irs_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_entries" ADD CONSTRAINT "fet_entries_restoredById_fkey" FOREIGN KEY ("restoredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "fet_entries_dueDate_idx" ON "fet_entries"("dueDate");
CREATE INDEX "fet_entries_reportedAt_idx" ON "fet_entries"("reportedAt");
CREATE INDEX "fet_entries_irsPaymentId_idx" ON "fet_entries"("irsPaymentId");
CREATE INDEX "fet_entries_tripId_idx" ON "fet_entries"("tripId");
CREATE INDEX "fet_entries_clientId_idx" ON "fet_entries"("clientId");
CREATE UNIQUE INDEX "fet_entries_paymentId_key" ON "fet_entries"("paymentId");
CREATE TABLE "fet_adjustments" (
  "id" UUID NOT NULL,
  "entryId" UUID NOT NULL,
  "kind" "FetAdjustmentKind" NOT NULL,
  "fetDelta" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "taxableDelta" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "effectiveDate" DATE NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "reportedAt" TIMESTAMPTZ,
  "reportedById" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" UUID,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedById" UUID,
  "deletedAt" TIMESTAMP(3),
  "deletedById" UUID,
  "restoredAt" TIMESTAMP(3),
  "restoredById" UUID,
  CONSTRAINT "fet_adjustments_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "fet_adjustments" ADD CONSTRAINT "fet_adjustments_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "fet_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fet_adjustments" ADD CONSTRAINT "fet_adjustments_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_adjustments" ADD CONSTRAINT "fet_adjustments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_adjustments" ADD CONSTRAINT "fet_adjustments_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_adjustments" ADD CONSTRAINT "fet_adjustments_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fet_adjustments" ADD CONSTRAINT "fet_adjustments_restoredById_fkey" FOREIGN KEY ("restoredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "fet_adjustments_entryId_idx" ON "fet_adjustments"("entryId");
