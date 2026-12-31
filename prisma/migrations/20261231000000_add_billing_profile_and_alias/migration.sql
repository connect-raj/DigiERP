-- Additive, idempotent migration: BillingProfile + CustomerAlias + Invoice billing profile fields.
-- Does NOT drop anything or add any NOT NULL constraint to existing tables.
-- Does NOT grant any privileges to website_reader.

-- 1. CreateTable BillingProfile
CREATE TABLE IF NOT EXISTS "BillingProfile" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "firmName" TEXT NOT NULL,
    "firmNameKey" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT NOT NULL,
    "gstin" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingProfile_pkey" PRIMARY KEY ("id")
);

-- 2. CreateTable CustomerAlias
CREATE TABLE IF NOT EXISTS "CustomerAlias" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "aliasKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerAlias_pkey" PRIMARY KEY ("id")
);

-- 3. AlterTable Invoice (nullable additive columns)
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "billingProfileId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "billedToName" TEXT;

-- 4. CreateIndex
CREATE INDEX IF NOT EXISTS "BillingProfile_customerId_idx" ON "BillingProfile"("customerId");
CREATE UNIQUE INDEX IF NOT EXISTS "BillingProfile_customerId_firmNameKey_key" ON "BillingProfile"("customerId", "firmNameKey");
CREATE UNIQUE INDEX IF NOT EXISTS "BillingProfile_one_default_per_customer" ON "BillingProfile"("customerId") WHERE "isDefault";

CREATE UNIQUE INDEX IF NOT EXISTS "CustomerAlias_aliasKey_key" ON "CustomerAlias"("aliasKey");
CREATE INDEX IF NOT EXISTS "CustomerAlias_customerId_idx" ON "CustomerAlias"("customerId");

CREATE INDEX IF NOT EXISTS "Invoice_billingProfileId_idx" ON "Invoice"("billingProfileId");

-- 5. AddForeignKey (guarded for idempotency)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'BillingProfile_customerId_fkey'
    ) THEN
        ALTER TABLE "BillingProfile"
            ADD CONSTRAINT "BillingProfile_customerId_fkey"
            FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'CustomerAlias_customerId_fkey'
    ) THEN
        ALTER TABLE "CustomerAlias"
            ADD CONSTRAINT "CustomerAlias_customerId_fkey"
            FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Invoice_billingProfileId_fkey'
    ) THEN
        ALTER TABLE "Invoice"
            ADD CONSTRAINT "Invoice_billingProfileId_fkey"
            FOREIGN KEY ("billingProfileId") REFERENCES "BillingProfile"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

-- 6. Backfill one default BillingProfile per existing Customer (idempotent)
-- Key formula must match lib/normalize.ts normalizeName():
--   s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
-- Requires PostgreSQL 13+ for gen_random_uuid() and normalize(..., NFKC).
INSERT INTO "BillingProfile" (
    "id",
    "customerId",
    "firmName",
    "firmNameKey",
    "address",
    "city",
    "state",
    "gstin",
    "isDefault",
    "isActive",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    c."id",
    c."firmName",
    lower(regexp_replace(btrim(normalize(c."firmName", NFKC)), '\s+', ' ', 'g')),
    c."address",
    c."city",
    c."state",
    c."gstin",
    true,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Customer" c
WHERE NOT EXISTS (
    SELECT 1
    FROM "BillingProfile" bp
    WHERE bp."customerId" = c."id"
      AND bp."isDefault" = true
);

-- 7. Backfill STANDARD invoices with their customer's default profile and billedToName (idempotent)
UPDATE "Invoice" i
SET
    "billingProfileId" = COALESCE(i."billingProfileId", bp."id"),
    "billedToName" = COALESCE(
        i."billedToName",
        NULLIF(btrim(i."snapshot"->'customer'->>'firmName'), ''),
        c."firmName"
    )
FROM "Customer" c
JOIN "BillingProfile" bp
  ON bp."customerId" = c."id"
 AND bp."isDefault" = true
WHERE i."customerId" = c."id"
  AND i."type" = 'STANDARD'
  AND (i."billingProfileId" IS NULL OR i."billedToName" IS NULL);
