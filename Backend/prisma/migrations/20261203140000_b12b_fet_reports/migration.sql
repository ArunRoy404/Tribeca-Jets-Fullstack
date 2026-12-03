-- Hand-written B12b migration. Deliberately not applied.
-- Commit the enum extension before using its value, while keeping one file.
BEGIN;
ALTER TYPE "EmailTemplateCategory" ADD VALUE 'FET_REPORT';
COMMIT;
BEGIN;
CREATE TYPE "FetReportPeriodKind" AS ENUM ('ENTRIES','MONTH','QUARTER','RANGE','OUTSTANDING');
CREATE TYPE "FetReportPeriod" AS ENUM ('MONTH','QUARTER');
CREATE SEQUENCE "fet_report_number_seq";
CREATE TABLE "fet_reports" (
 "id" uuid NOT NULL PRIMARY KEY, "number" varchar(20) NOT NULL UNIQUE,
 "periodKind" "FetReportPeriodKind" NOT NULL, "periodFrom" date, "periodTo" date,
 "entryCount" integer NOT NULL, "taxableTotal" numeric(12,2) NOT NULL, "fetTotal" numeric(12,2) NOT NULL,
 "lines" jsonb NOT NULL, "sentAt" timestamptz, "sentById" uuid REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "createdById" uuid REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "updatedAt" timestamp(3) NOT NULL, "updatedById" uuid REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "deletedAt" timestamp(3), "deletedById" uuid REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "restoredAt" timestamp(3), "restoredById" uuid REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "fet_reports_createdAt_idx" ON "fet_reports"("createdAt");
CREATE TABLE "fet_report_items" (
 "id" uuid NOT NULL PRIMARY KEY, "reportId" uuid NOT NULL REFERENCES "fet_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "entryId" uuid REFERENCES "fet_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "adjustmentId" uuid REFERENCES "fet_adjustments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "createdById" uuid REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "fet_report_items_exactly_one" CHECK (num_nonnulls("entryId", "adjustmentId") = 1)
);
CREATE UNIQUE INDEX "fet_report_items_reportId_entryId_key" ON "fet_report_items"("reportId","entryId");
CREATE UNIQUE INDEX "fet_report_items_reportId_adjustmentId_key" ON "fet_report_items"("reportId","adjustmentId");
ALTER TABLE "email_messages" ADD COLUMN "fetReportId" uuid REFERENCES "fet_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE, ADD COLUMN "cc" text[] NOT NULL DEFAULT '{}';
CREATE INDEX "email_messages_fetReportId_idx" ON "email_messages"("fetReportId");
ALTER TABLE "company_settings" ADD COLUMN "accountantName" varchar(120), ADD COLUMN "accountantEmail" varchar(254), ADD COLUMN "accountantCc" text[] NOT NULL DEFAULT '{}', ADD COLUMN "fetReportSubject" varchar(200), ADD COLUMN "fetReportBody" text, ADD COLUMN "fetReportPeriod" "FetReportPeriod" NOT NULL DEFAULT 'MONTH';
-- The category was committed above before this starter template uses it.
INSERT INTO "email_templates" ("id","name","category","subject","body","updatedAt")
VALUES ('b12b0000-0000-4000-8000-000000000001','FET_REPORT','FET_REPORT','FET report {report_number} - {report_period}','Dear {accountant_name},

Please find attached {report_number} for {report_period}: {report_entry_count} entries, FET {report_fet_total}.

Regards,
{broker_name}',CURRENT_TIMESTAMP);

COMMIT;
