ALTER TABLE "notifications" ADD COLUMN "dedupeKey" VARCHAR(200);
CREATE UNIQUE INDEX "notifications_recipientId_dedupeKey_key" ON "notifications"("recipientId", "dedupeKey");

ALTER TYPE "NotificationKind" ADD VALUE 'FOLLOW_UP_DUE';
ALTER TYPE "NotificationKind" ADD VALUE 'INVOICE_DUE';
ALTER TYPE "NotificationKind" ADD VALUE 'INVOICE_OVERDUE';
ALTER TYPE "NotificationKind" ADD VALUE 'OPERATOR_BILL_DUE';
ALTER TYPE "NotificationKind" ADD VALUE 'OPERATOR_BILL_OVERDUE';
ALTER TYPE "NotificationKind" ADD VALUE 'QUOTE_EXPIRING';
ALTER TYPE "NotificationKind" ADD VALUE 'FLIGHT_STATUS';

-- Preserve the old email control's value in the sole notification email switch.
UPDATE "company_settings" SET "notificationEmailsEnabled" = "emailNotifications";
-- The legacy email switch had no reader; its value is preserved above.
ALTER TABLE "company_settings" DROP COLUMN "emailNotifications";
-- The bell is always on; the unused in-app switch never controlled delivery.
ALTER TABLE "company_settings" DROP COLUMN "inAppNotifications";
