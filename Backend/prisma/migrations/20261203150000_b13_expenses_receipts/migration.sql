-- Hand-written B13 migration. No existing expenses to backfill.
CREATE TYPE "TripExpenseCategory" AS ENUM ('CATERING', 'TRANSPORTATION', 'OTHER');
CREATE TABLE "trip_expenses" (
  "id" UUID NOT NULL,
  "tripId" UUID NOT NULL,
  "category" "TripExpenseCategory" NOT NULL,
  "description" VARCHAR(200),
  "amount" DECIMAL(12,2) NOT NULL,
  "incurredOn" DATE,
  "includedInProfit" BOOLEAN NOT NULL DEFAULT true,
  "receiptUploadId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" UUID,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedById" UUID,
  "deletedAt" TIMESTAMP(3),
  "deletedById" UUID,
  "restoredAt" TIMESTAMP(3),
  "restoredById" UUID,
  CONSTRAINT "trip_expenses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trip_expenses_other_description" CHECK ("category" <> 'OTHER' OR NULLIF(BTRIM("description"), '') IS NOT NULL),
  CONSTRAINT "trip_expenses_positive_amount" CHECK ("amount" > 0),
  CONSTRAINT "trip_expenses_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trip_expenses_receiptUploadId_fkey" FOREIGN KEY ("receiptUploadId") REFERENCES "uploads"("id") ON DELETE RESTRICT ON UPDATE CASCADE
, CONSTRAINT "trip_expenses_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
, CONSTRAINT "trip_expenses_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
, CONSTRAINT "trip_expenses_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
, CONSTRAINT "trip_expenses_restoredById_fkey" FOREIGN KEY ("restoredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "trip_expenses_tripId_deletedAt_idx" ON "trip_expenses"("tripId","deletedAt");
CREATE INDEX "trip_expenses_receiptUploadId_idx" ON "trip_expenses"("receiptUploadId");

