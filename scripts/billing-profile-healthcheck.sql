-- Healthcheck for BillingProfile + CustomerAlias invariants.
-- Run after applying migration and after deploying the new app code.
-- Every count below should be 0.

-- 1. Customers without exactly one default BillingProfile (expect 0)
SELECT
    'customers_without_exactly_one_default_profile' AS check_name,
    COUNT(*) AS issue_count
FROM (
    SELECT
        c."id",
        COUNT(bp."id") FILTER (WHERE bp."isDefault" = true) AS default_count
    FROM "Customer" c
    LEFT JOIN "BillingProfile" bp ON bp."customerId" = c."id"
    GROUP BY c."id"
    HAVING COUNT(bp."id") FILTER (WHERE bp."isDefault" = true) <> 1
) t

UNION ALL

-- 2. STANDARD invoices missing billingProfileId (expect 0)
SELECT
    'standard_invoices_missing_billing_profile_id' AS check_name,
    COUNT(*) AS issue_count
FROM "Invoice"
WHERE "type" = 'STANDARD'
  AND "billingProfileId" IS NULL

UNION ALL

-- 3. STANDARD invoices missing billedToName (expect 0)
SELECT
    'standard_invoices_missing_billed_to_name' AS check_name,
    COUNT(*) AS issue_count
FROM "Invoice"
WHERE "type" = 'STANDARD'
  AND "billedToName" IS NULL

UNION ALL

-- 4. OPENING_BALANCE invoices that unexpectedly have billingProfileId or billedToName (expect 0)
SELECT
    'opening_balance_invoices_with_billing_profile' AS check_name,
    COUNT(*) AS issue_count
FROM "Invoice"
WHERE "type" = 'OPENING_BALANCE'
  AND ("billingProfileId" IS NOT NULL OR "billedToName" IS NOT NULL);
