ALTER TABLE "invoices" ALTER COLUMN "tripId" DROP NOT NULL;
ALTER TABLE "invoices" ADD COLUMN "description" VARCHAR(300),
  ADD COLUMN "fetRate" DECIMAL(6,4);
ALTER TABLE "client_credits" ADD COLUMN "beforeFet" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tripless_description_check"
  CHECK ("tripId" IS NOT NULL OR "description" IS NOT NULL);
