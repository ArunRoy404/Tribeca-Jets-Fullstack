CREATE TYPE "TripTransferStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'WITHDRAWN', 'CANCELLED');
CREATE TYPE "TripCommissionMode" AS ENUM ('FOLLOW', 'KEEP', 'SPLIT');
ALTER TYPE "CommissionChangeKind" ADD VALUE 'TRANSFER';
ALTER TYPE "CommissionChangeKind" ADD VALUE 'SPLIT';
ALTER TYPE "NotificationKind" ADD VALUE 'TRIP_TRANSFER_REQUESTED';
ALTER TYPE "NotificationKind" ADD VALUE 'TRIP_TRANSFER_DECIDED';
ALTER TABLE "commissions" ADD COLUMN "sharePercent" DECIMAL(5,2) NOT NULL DEFAULT 100;
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_share_percent_check" CHECK ("sharePercent" > 0 AND "sharePercent" <= 100);
CREATE TABLE "trip_transfers" (
  "id" UUID NOT NULL,
  "tripId" UUID NOT NULL,
  "fromBrokerId" UUID,
  "toBrokerId" UUID,
  "status" "TripTransferStatus" NOT NULL DEFAULT 'PENDING',
  "note" VARCHAR(500),
  "decidedAt" TIMESTAMPTZ,
  "decidedById" UUID,
  "decisionNote" VARCHAR(500),
  "commissionMode" "TripCommissionMode",
  "clientReassigned" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" UUID,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedById" UUID,
  CONSTRAINT "trip_transfers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trip_transfers_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trip_transfers_fromBrokerId_fkey" FOREIGN KEY ("fromBrokerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "trip_transfers_toBrokerId_fkey" FOREIGN KEY ("toBrokerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trip_transfers_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "trip_transfers_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "trip_transfers_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "trip_transfers_one_pending" ON "trip_transfers"("tripId") WHERE status = 'PENDING';
CREATE INDEX "trip_transfers_createdById_createdAt_idx" ON "trip_transfers"("createdById", "createdAt" DESC);
CREATE INDEX "trip_transfers_status_createdAt_idx" ON "trip_transfers"("status", "createdAt" DESC);
