# CampusFix — Production Supabase Recovery Execution Plan

**Last Updated:** 2026-12-02  
**Project Directory:** `/home/aakash11/Documents/Projects/CampusFix`  
**Target:** Existing Production Supabase PostgreSQL Database (`0` rows, Migration 01 tables/enums/indexes already present)

---

## 1. Confirmed vs. Previously Observed Baseline

- **Confirmed locally:** All 7 migrations (`01`–`06` + `20261202000001`) execute cleanly in sequence and pass 18/18 SQL security tests on PostgreSQL 17 (`campusfix_recovery_sim` with mocked `auth`/`storage`).
- **Previously observed production state (re-verify right before executing!):**
  - 8 core tables exist (`assignments`, `issue_group_members`, `issue_groups`, `issue_updates`, `issues`, `notifications`, `profiles`, `ticket_counters`) with RLS already enabled and ~0 rows.
  - 7 baseline enums and 13 `idx_*` indexes exist.
  - 0 functions, 0 triggers, 0 RLS policies, no `issue-attachments` bucket, and no Migration 05 catalogs/columns exist.

---

## 2. Backup & Safety Prerequisites (Before Running Any SQL)

1. **Take a Supabase Database Backup / Snapshot** in **Supabase Dashboard → Database → Backups** (or verify recent automated backup / run `pg_dump --schema-only` if on free tier without PITR) before starting.
2. **Re-run `supabase/diagnostics/production_preflight.sql` (read-only)** in Supabase SQL Editor to verify nothing changed since the earlier pre-flight inspection.
   - **Stop Condition 1:** If any `CONFLICT` row appears (unexpected legacy functions, triggers, sequences, or policies), **STOP** and inspect before proceeding.
   - **Stop Condition 2:** If any Migration 01 table/enum/index is suddenly `MISSING`, **STOP** and resolve before continuing.
3. **Use Supabase Dashboard → SQL Editor** (runs as privileged `postgres` owner role). Do **not** execute under a low-privilege pooled user.
4. **Never wrap multiple migrations or `ALTER TYPE ... ADD VALUE` with DML in a single `BEGIN; ... COMMIT;` block.**

---

## 3. Exact Production Execution Order

1. **SKIP Migration 01** (`supabase/migrations/20261130000001_initial_schema.sql`) — Schema objects already exist.
2. **Execute Migration 02:** `supabase/migrations/20261130000002_functions_and_triggers.sql`
3. **Execute Migration 03:** `supabase/migrations/20261130000003_row_level_security.sql`
4. **Execute Migration 04:** `supabase/migrations/20261130000004_storage_setup.sql`
5. **Execute Migration 05:** `supabase/migrations/20261201000001_catalogs_and_lifecycle.sql` *(Run as its own autocommitted execution; optionally run lines 6–7 `ALTER TYPE` first, then lines 10–439.)*
6. **Execute Migration 06:** `supabase/migrations/20261201000002_security_hardening.sql`
7. **Execute Migration 07 (Hardening):** `supabase/migrations/20261202000001_trigger_security_hardening.sql`

> *(Optional if using Supabase CLI later: run `supabase migration repair --status applied 20261130000001` so CLI tracking reflects that Migration 01 was skipped.)*

---

## 4. Step-by-Step Verification Queries

### After Migration 02 (`20261130000002_functions_and_triggers.sql`)
```sql
SELECT routine_name FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'generate_ticket_number','handle_new_user','protect_profile_security',
    'protect_issue_integrity','log_issue_lifecycle_update','prevent_audit_tampering'
  )
ORDER BY routine_name;
-- Expected: 6 rows

SELECT n.nspname AS schema_name, c.relname AS table_name, t.tgname
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal
  AND t.tgname IN (
    'tr_generate_ticket_number','on_auth_user_created',
    'tr_protect_profile_security','tr_protect_issue_integrity',
    'tr_log_issue_lifecycle','tr_prevent_audit_tampering'
  )
ORDER BY schema_name, table_name, t.tgname;
-- Expected: 6 triggers (including on_auth_user_created on auth.users)
```

### After Migration 03 (`20261130000003_row_level_security.sql`)
```sql
SELECT tablename, count(*) AS policies
FROM pg_policies WHERE schemaname = 'public'
GROUP BY tablename ORDER BY tablename;
-- Expected: 17 policies across 7 tables

SELECT table_name, array_agg(privilege_type ORDER BY privilege_type) AS privs
FROM information_schema.role_table_grants
WHERE grantee = 'authenticated' AND table_schema = 'public'
GROUP BY table_name ORDER BY table_name;
-- Expected: SELECT/INSERT/UPDATE/DELETE grants present for authenticated on domain tables
```

### After Migration 04 (`20261130000004_storage_setup.sql`)
```sql
SELECT id, public, file_size_limit, allowed_mime_types
FROM storage.buckets WHERE id = 'issue-attachments';
-- Expected: 1 row (public=false, file_size_limit=5242880)

SELECT policyname, cmd FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
  AND policyname IN ('issue_attachments_insert','issue_attachments_select','issue_attachments_delete')
ORDER BY policyname;
-- Expected: 3 policies (DELETE, INSERT, SELECT)
```
- **Failure Recovery for Migration 04:** If lines 22–61 fail with `ERROR: 42501: must be owner of table objects`, confirm `issue-attachments` bucket was created (query #1 above), then create the exact 3 policies (`issue_attachments_insert`, `issue_attachments_select`, `issue_attachments_delete`) in **Supabase Dashboard → Storage → `issue-attachments` → Policies** UI before proceeding.

### After Migration 05 (`20261201000001_catalogs_and_lifecycle.sql`)
```sql
SELECT e.enumlabel FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public' AND t.typname = 'issue_status'
ORDER BY e.enumsortorder;
-- Expected: 9 labels including UNDER_REVIEW and APPROVED

SELECT (SELECT count(*) FROM public.categories) AS categories_count,
       (SELECT count(*) FROM public.campus_locations) AS locations_count;
-- Expected: 8 categories, 15 campus_locations
```

### After Migration 06 (`20261201000002_security_hardening.sql`)
```sql
SELECT c.relname, c.relrowsecurity FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname;
-- Expected: 10 tables, all relrowsecurity = true

SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ticket_counters';
-- Expected: 0
```

### After Migration 07 (`20261202000001_trigger_security_hardening.sql`)
```sql
SELECT routine_name FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN ('is_trusted_service_context','protect_issue_insert_integrity')
ORDER BY routine_name;
-- Expected: 2 rows

SELECT grantee, routine_name, privilege_type
FROM information_schema.role_routine_grants
WHERE routine_schema = 'public'
  AND routine_name IN ('is_admin','is_trusted_service_context','generate_ticket_number')
  AND grantee IN ('PUBLIC','anon','authenticated')
ORDER BY routine_name, grantee;
-- Expected: ONLY is_admin -> authenticated (EXECUTE); zero PUBLIC or anon grants
```

---

## 5. Failure Recovery & Rollback Considerations

- **Never blindly re-run a partially failed migration that contains non-idempotent `CREATE POLICY` (`03`, `04`) or `CREATE TYPE` (`01`).**
- If **Migration 03** fails mid-file: inspect `pg_policies` to see which policies already created, and run only the remaining `CREATE POLICY` statements (or `DROP POLICY IF EXISTS` before the failed policy).
- If **Migration 05** fails after `ALTER TYPE` lines 6–7: lines 6–7 (`ADD VALUE IF NOT EXISTS`) commit outside transactions; lines 10–439 use `IF NOT EXISTS` / `ON CONFLICT DO NOTHING` / `DROP POLICY IF EXISTS`, **except** verify whether `issues.category` already converted to `TEXT` before re-running lines 48–61 (`ALTER COLUMN category TYPE TEXT USING category::TEXT` also succeeds safely if already `TEXT`).
- **Migration 06 & Migration 07** are fully idempotent (`CREATE OR REPLACE FUNCTION`, `DROP POLICY IF EXISTS`, `DROP TRIGGER IF EXISTS`, `ENABLE ROW LEVEL SECURITY`) and can be safely re-run if interrupted.
- **Rollback strategy:** Because Migrations `02`–`07` add functions, triggers, policies, catalogs, and hardening without destroying existing data, rolling back to pre-recovery state means restoring the pre-migration Supabase snapshot taken in Section 2 Step 1 (never `DROP` tables manually on production).
