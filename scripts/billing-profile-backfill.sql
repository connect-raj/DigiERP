-- Re-runnable backfill for BillingProfile + Invoice.billingProfileId / billedToName.
-- Safe to run repeatedly (e.g., to repair customers/invoices created by old app code
-- between running the migration and finishing deployment).

BEGIN;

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

COMMIT;
