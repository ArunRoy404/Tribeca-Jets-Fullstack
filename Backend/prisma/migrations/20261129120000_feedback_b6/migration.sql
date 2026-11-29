-- Additive only: existing messages marked no document.
ALTER TYPE "TaskSystemKind" ADD VALUE 'EMAIL_FAILED';
ALTER TYPE "EmailTemplateCategory" ADD VALUE 'OPERATOR_REQUEST';
ALTER TABLE "email_messages"
  ADD COLUMN "itineraryId" UUID,
  ADD COLUMN "tripRequestId" UUID,
  ADD COLUMN "operatorQuoteId" UUID,
  ADD COLUMN "markedSent" JSONB;
CREATE INDEX "email_messages_itineraryId_idx" ON "email_messages"("itineraryId");
CREATE INDEX "email_messages_tripRequestId_idx" ON "email_messages"("tripRequestId");
CREATE INDEX "email_messages_operatorQuoteId_idx" ON "email_messages"("operatorQuoteId");
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_itineraryId_fkey" FOREIGN KEY ("itineraryId") REFERENCES "itineraries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_tripRequestId_fkey" FOREIGN KEY ("tripRequestId") REFERENCES "trip_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_operatorQuoteId_fkey" FOREIGN KEY ("operatorQuoteId") REFERENCES "operator_quotes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
