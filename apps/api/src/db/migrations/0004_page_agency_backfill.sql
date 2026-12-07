-- Page ownership backfill. Before this, any page could be used by any agency.
-- 1. A page takes the agency of its earliest campaign.
UPDATE "pages" p
SET "agency_id" = (
  SELECT c."agency_id" FROM "campaigns" c
  WHERE c."page_id" = p."id"
  ORDER BY c."campaign_date", c."created_at"
  LIMIT 1
)
WHERE p."agency_id" IS NULL;

-- 2. Where other agencies also ran campaigns on that page, each of them gets its own copy
--    of the page (new Page ID, same name and details) and its campaigns move to the copy.
--    Campaign IDs, amounts and allocations are untouched.
DO $$
DECLARE
  r record;
  new_id uuid;
BEGIN
  FOR r IN
    SELECT DISTINCT c."page_id", c."agency_id"
    FROM "campaigns" c JOIN "pages" p ON p."id" = c."page_id"
    WHERE p."agency_id" IS DISTINCT FROM c."agency_id"
  LOOP
    INSERT INTO "pages" ("code", "agency_id", "name", "platform", "handle", "notes", "status", "created_by_id")
    SELECT 'PG-' || lpad(nextval('page_code_seq')::text, 4, '0'), r."agency_id", "name", "platform", "handle", "notes", "status", "created_by_id"
    FROM "pages" WHERE "id" = r."page_id"
    RETURNING "id" INTO new_id;
    UPDATE "campaigns" SET "page_id" = new_id WHERE "page_id" = r."page_id" AND "agency_id" = r."agency_id";
  END LOOP;
END $$;
-- Pages with no campaigns keep a null agency until someone assigns one on the page screen.
