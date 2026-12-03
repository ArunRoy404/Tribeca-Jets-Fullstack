ALTER TYPE "VerificationPurpose" ADD VALUE 'PASSWORD_LINK';
ALTER TABLE "verification_codes" ALTER COLUMN "codeHash" DROP NOT NULL;
ALTER TABLE "users" ADD COLUMN "passwordChangeRequired" BOOLEAN NOT NULL DEFAULT false;
