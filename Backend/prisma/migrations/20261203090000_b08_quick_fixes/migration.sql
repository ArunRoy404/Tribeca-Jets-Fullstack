BEGIN;

ALTER TYPE "DocumentCategory" ADD VALUE 'CONTRACT' AFTER 'CHARTER_AGREEMENT';
ALTER TYPE "NotificationKind" ADD VALUE 'TRIP_APPROVAL_REQUESTED';
ALTER TYPE "NotificationKind" ADD VALUE 'TRIP_APPROVAL_DECIDED';
ALTER TYPE "NotificationKind" ADD VALUE 'TRIP_ASSIGNED';
ALTER TABLE "clients" ADD COLUMN "referredByUserId" UUID,
 ADD COLUMN "referredByName" VARCHAR(200),
 ADD CONSTRAINT "clients_referredByUserId_fkey" FOREIGN KEY ("referredByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "clients_referredByUserId_idx" ON "clients"("referredByUserId");
CREATE TABLE "airport_fbos" (
 "id" UUID NOT NULL PRIMARY KEY,
 "airportId" UUID NOT NULL,
 "name" VARCHAR(200) NOT NULL,
 "addressLine" VARCHAR(300), "city" VARCHAR(120), "region" VARCHAR(120),
 "postalCode" VARCHAR(20), "country" VARCHAR(120), "phone" VARCHAR(40),
 "email" VARCHAR(254), "notes" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "createdById" UUID, "updatedAt" TIMESTAMP(3) NOT NULL, "updatedById" UUID,
 "deletedAt" TIMESTAMP(3), "deletedById" UUID,
 "restoredAt" TIMESTAMP(3), "restoredById" UUID,
 CONSTRAINT "airport_fbos_airportId_fkey" FOREIGN KEY ("airportId") REFERENCES "airports"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "airport_fbos_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "airport_fbos_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "airport_fbos_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "airport_fbos_restoredById_fkey" FOREIGN KEY ("restoredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "airport_fbos_airportId_deletedAt_idx" ON "airport_fbos"("airportId", "deletedAt");
ALTER TABLE "airports" ADD COLUMN "defaultFboId" UUID,
 ADD CONSTRAINT "airports_defaultFboId_fkey" FOREIGN KEY ("defaultFboId") REFERENCES "airport_fbos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "trip_legs" ADD COLUMN "departureFboId" UUID, ADD COLUMN "arrivalFboId" UUID,
 ADD CONSTRAINT "trip_legs_departureFboId_fkey" FOREIGN KEY ("departureFboId") REFERENCES "airport_fbos"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 ADD CONSTRAINT "trip_legs_arrivalFboId_fkey" FOREIGN KEY ("arrivalFboId") REFERENCES "airport_fbos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "company_settings" ADD COLUMN "notificationEmailsEnabled" BOOLEAN NOT NULL DEFAULT true;
-- Preserve airport defaults, including archived airports.
WITH inserted AS (
 INSERT INTO "airport_fbos" ("id", "airportId", "name", "updatedAt")
 SELECT gen_random_uuid(), "id", btrim("assignedFbo"), CURRENT_TIMESTAMP FROM "airports"
 WHERE nullif(btrim("assignedFbo"), '') IS NOT NULL
 RETURNING "id", "airportId"
)
UPDATE "airports" a SET "defaultFboId" = i."id" FROM inserted i WHERE a."id" = i."airportId";
-- A document's old single pair belongs to its trip's first live leg only.
-- Fail rather than discard legacy text if the trip has no live leg.
DO $$
DECLARE r RECORD; f UUID; side TEXT; airport UUID; label TEXT;
BEGIN
 FOR r IN SELECT i."departureFbo", i."arrivalFbo", l."id" AS leg_id,
   l."originAirportId", l."destinationAirportId"
   FROM "itineraries" i LEFT JOIN LATERAL (
     SELECT * FROM "trip_legs" WHERE "tripId" = i."tripId" AND "deletedAt" IS NULL ORDER BY "sequence", "id" LIMIT 1
   ) l ON true
 LOOP
  FOREACH side IN ARRAY ARRAY['departure', 'arrival'] LOOP
   label := nullif(btrim(CASE WHEN side = 'departure' THEN r."departureFbo" ELSE r."arrivalFbo" END), '');
   IF label IS NULL THEN CONTINUE; END IF;
   IF r.leg_id IS NULL THEN RAISE EXCEPTION 'Legacy itinerary FBO has no live trip leg'; END IF;
   airport := CASE WHEN side = 'departure' THEN r."originAirportId" ELSE r."destinationAirportId" END;
   SELECT "id" INTO f FROM "airport_fbos" WHERE "airportId" = airport AND lower("name") = lower(label) ORDER BY "createdAt", "id" LIMIT 1;
   IF f IS NULL THEN
    f := gen_random_uuid();
    INSERT INTO "airport_fbos" ("id", "airportId", "name", "updatedAt") VALUES (f, airport, label, CURRENT_TIMESTAMP);
   END IF;
   IF side = 'departure' THEN
    UPDATE "trip_legs" SET "departureFboId" = f WHERE "id" = r.leg_id AND "departureFboId" IS NULL;
   ELSE
    UPDATE "trip_legs" SET "arrivalFboId" = f WHERE "id" = r.leg_id AND "arrivalFboId" IS NULL;
   END IF;
  END LOOP;
 END LOOP;
END $$;
-- Data moved to airport_fbos and airports.defaultFboId above.
ALTER TABLE "airports" DROP COLUMN "assignedFbo";
-- Data moved to the first live trip leg's departureFboId above.
ALTER TABLE "itineraries" DROP COLUMN "departureFbo";
-- Data moved to the first live trip leg's arrivalFboId above.
ALTER TABLE "itineraries" DROP COLUMN "arrivalFbo";

COMMIT;
