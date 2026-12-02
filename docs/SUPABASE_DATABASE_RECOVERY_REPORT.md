# CampusFix — Supabase Production Database Recovery Report

**Investigation Date:** 2026-12-02  
**Project Directory:** `/home/aakash11/Documents/Projects/CampusFix`  
**Investigation Scope:** Historical read-only forensic comparison of an observed Supabase database state against migrations 01-06 as described at the time of this report. This report does not assess migrations 07-09 or the current hosted schema.
**Safety Posture:** Zero SQL executed against Supabase, zero migrations modified, zero objects dropped/reset, zero secrets accessed.

> **Historical record - not an execution plan:** The recovery steps later in this report are
> obsolete and must not be followed. Use the current nine-migration order in
> `supabase/migrations/README.md` and the safety gates in
> `docs/PRODUCTION_RECOVERY_EXECUTION_PLAN.md`. No existing hosted database should be
> changed without schema inspection, a validated backup, reviewed SQL, and explicit approval.

---

## 1. Forensic Diagnosis: What Was Previously Executed

Comparing the observed Supabase database state against every SQL artifact in the repository establishes the exact prior execution history:

- **Observed state:**
  - **8 `public` tables exist:** `assignments`, `issue_group_members`, `issue_groups`, `issue_updates`, `issues`, `notifications`, `profiles`, `ticket_counters` (all with ~0 rows).
  - **Existing enums:** includes `user_role` (`STUDENT`, `ADMIN`).
  - **Public functions:** 0 found.
  - **Public triggers:** 0 found.
  - **Re-running Migration 01 (`20261130000001_initial_schema.sql`) failed with:** `ERROR: type "user_role" already exists`.
- **Conclusion:**
  1. **`20261130000001_initial_schema.sql` already executed previously** — it is the **only** script in the entire repository that creates `public.ticket_counters` alongside the 7 core domain tables (`docs/DATABASE_DESIGN.md` used a `SEQUENCE ticket_number_seq` instead of `ticket_counters`).
  2. When `20261130000001_initial_schema.sql` was run a second time, PostgreSQL aborted at line 10 (`CREATE TYPE public.user_role AS ENUM`) because `CREATE TYPE` is not guarded by `IF NOT EXISTS`.
  3. **Migrations 02, 03, 05, and 06 were NOT applied** (confirmed by 0 public functions, 0 public triggers, and absence of `categories` and `campus_locations`).
  4. **Migration 04 (`storage_setup.sql`) could not have completed its policies** because all three `storage.objects` policies depend on `public.is_admin()` (which does not exist). However, its `INSERT INTO storage.buckets` block or stray snippets from `docs/DATABASE_DESIGN.md` *must* be checked read-only before applying `000003` and `000004`.

---

## 2. Repository-Wide Check for SQL Outside `supabase/migrations/`

A full workspace scan for SQL DDL (`CREATE TABLE|TYPE|SEQUENCE|FUNCTION|TRIGGER|POLICY`, `ALTER TYPE`) found only one external SQL source:

- `docs/DATABASE_DESIGN.md` (lines 113–621): architectural documentation containing draft DDL snippets.
  - **Key differences from canonical migrations:**
    - Defines `SEQUENCE ticket_number_seq START WITH 1001` instead of `table ticket_counters`.
    - Defines differently named triggers (`tr_protect_profile_role`, `tr_log_issue_transition`) and functions (`protect_profile_role`, `log_issue_status_transition`).
    - Defines differently named RLS policies (e.g., `"Users can view own profile"`, `"Students read own issues, Admins read all"`, `"Authenticated users upload issue images"`, `"Authorized users read issue images"`).
    - **Security risk if `DATABASE_DESIGN.md` storage read policy was ever pasted:** Line 593 (`"Authorized users read issue images"`) allows any authenticated user to read `bucket_id = 'issue-attachments'` without checking `is_admin()` or `issues.reporter_id`.
- `supabase/tests/database_security_test.sql`: transactional test script (`BEGIN; ... ROLLBACK;`) with no persistent DDL.

Because `ticket_counters` exists and 0 functions/triggers exist, the database clearly came from `20261130000001_initial_schema.sql`, though Step 1 of the recovery sequence includes a read-only check for stray `ticket_number_seq` or `pg_policies` rows just in case.

---

## 3. Object-by-Object Comparison Against Migrations 01–06

### Migration 01: `supabase/migrations/20261130000001_initial_schema.sql` — **APPLIED (Verify Indexes)**
| Category | Expected Objects | Current Status | Notes |
| :--- | :--- | :--- | :--- |
| Extensions | `uuid-ossp`, `pgcrypto` | Likely Present | `CREATE EXTENSION IF NOT EXISTS` |
| Enums (7) | `user_role`, `issue_category`, `issue_priority`, `issue_status`, `update_type`, `group_status`, `notification_type` | **Present** (`user_role` confirmed) | All 7 must be verified in `pg_type` in case `000001` halted mid-script |
| Tables (8) | `ticket_counters`, `profiles`, `issues`, `assignments`, `issue_updates`, `issue_groups`, `issue_group_members`, `notifications` | **Present (8/8 confirmed)** | Row counts ~0 |
| Indexes (13) | `idx_profiles_role`, `idx_profiles_email`, `idx_issues_*` (7), `idx_assignments_issue_id`, `idx_updates_issue_id`, `idx_group_members_group_id`, `idx_notifications_user_unread` | **Unverified** | Verify via `pg_indexes`; safe to re-run lines 190–204 (`IF NOT EXISTS`) if any are missing |

### Migration 02: `supabase/migrations/20261130000002_functions_and_triggers.sql` — **NOT APPLIED**
| Category | Expected Objects | Current Status |
| :--- | :--- | :--- |
| Public Functions (6) | `generate_ticket_number()`, `handle_new_user()`, `protect_profile_security()`, `protect_issue_integrity()`, `log_issue_lifecycle_update()`, `prevent_audit_tampering()` | **Missing (0/6)** |
| Triggers (6) | `tr_generate_ticket_number` (`issues`), `on_auth_user_created` (`auth.users`), `tr_protect_profile_security` (`profiles`), `tr_protect_issue_integrity` (`issues`), `tr_log_issue_lifecycle` (`issues`), `tr_prevent_audit_tampering` (`issue_updates`) | **Missing (0/6)** |

### Migration 03: `supabase/migrations/20261130000003_row_level_security.sql` — **NOT APPLIED (Check RLS Flags)**
| Category | Expected Objects | Current Status |
| :--- | :--- | :--- |
| Role Block | `DO $$ ... CREATE ROLE authenticated/anon/service_role` | Built-in on Supabase Cloud (`IF NOT EXISTS` is a safe no-op) |
| Public Function (1) | `public.is_admin()` | **Missing** |
| RLS Enabled (7) | `profiles`, `issues`, `assignments`, `issue_updates`, `issue_groups`, `issue_group_members`, `notifications` | **Unverified** (may be disabled or enabled; `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` is idempotent) |
| Policies (17) | `profiles` (3), `issues` (4), `assignments` (2), `issue_updates` (2), `issue_groups` (1), `issue_group_members` (1), `notifications` (4) | **Missing** (cannot succeed without `public.is_admin()`) |

### Migration 04: `supabase/migrations/20261130000004_storage_setup.sql` — **NOT APPLIED (Bucket Unverified)**
| Category | Expected Objects | Current Status |
| :--- | :--- | :--- |
| Storage Bucket (1) | `storage.buckets` row `'issue-attachments'` (`public = FALSE`, 5 MB, JPEG/PNG/WebP) | **Unverified** (idempotent via `ON CONFLICT DO UPDATE`) |
| Storage Policies (3) | `issue_attachments_insert`, `issue_attachments_select`, `issue_attachments_delete` on `storage.objects` | **Missing** (depend on `public.is_admin()`) |

### Migration 05: `supabase/migrations/20261201000001_catalogs_and_lifecycle.sql` — **NOT APPLIED**
| Category | Expected Objects | Current Status |
| :--- | :--- | :--- |
| Enum Extension | `issue_status` values `'UNDER_REVIEW'`, `'APPROVED'` | **Missing** |
| New Columns (2) | `profiles.is_active`, `issue_updates.is_internal` | **Missing** |
| New Tables (2) | `public.categories` (seeded 8 rows), `public.campus_locations` (seeded 15 rows) | **Missing** |
| Column Migration | `issues.category` & `issues.ai_suggested_category` -> `TEXT` + FK `issues_category_fkey` | **Missing** |
| Indexes (2) | `idx_categories_active`, `idx_locations_active` | **Missing** |
| Functions Replaced (3) | `protect_profile_security()`, `log_issue_lifecycle_update()`, `protect_issue_integrity()` | **Missing** |
| Policies | RLS on `categories` & `campus_locations` (4 policies); replaces `updates_select_policy`, `updates_insert_policy`, `issues_update_policy` | **Missing** |

### Migration 06: `supabase/migrations/20261201000002_security_hardening.sql` — **NOT APPLIED**
| Category | Expected Objects | Current Status |
| :--- | :--- | :--- |
| RLS Enabled | `public.ticket_counters` | **Missing** |
| Functions Replaced (4) | `is_admin()`, `protect_profile_security()`, `protect_issue_integrity()`, `handle_new_user()` | **Missing** |
| New Function & Trigger | `protect_profile_insert_security()` + `tr_protect_profile_insert_security` (`profiles`) | **Missing** |
| Policy Replaced | `profiles_insert_policy` (`WITH CHECK (public.is_admin())`) | **Missing** |

---

## 4. Identified Conflicts & Risks

1. **Non-Idempotent `CREATE TYPE` in Migration 01 (`20261130000001`):**  
   Re-running `20261130000001_initial_schema.sql` directly will always fail with `type "user_role" already exists` because the 7 enums already exist. **Fix:** Do not re-run lines 1–64 of Migration 01; verify all 7 enums, 8 tables, and 13 indexes exist, and only run missing `CREATE INDEX IF NOT EXISTS` statements if any of the 13 indexes are absent.
2. **Non-Idempotent `CREATE POLICY` in Migrations 03 & 04 (`20261130000003`, `20261130000004`):**  
   Neither file uses `DROP POLICY IF EXISTS` before `CREATE POLICY`. Because `public.is_admin()` does not exist, these 20 policies are almost certainly absent; however, if any policy with the same name was manually created, `CREATE POLICY` will throw `policy "..." already exists`. Checking `pg_policies` first eliminates any surprise.
3. **Potential Stray `DATABASE_DESIGN.md` Artifacts:**  
   If any draft policies or sequences from `docs/DATABASE_DESIGN.md` (especially `"Authorized users read issue images"` on `storage.objects` or `ticket_number_seq`) were executed earlier, they would not match migration policy names and could weaken storage privacy. Step 1 below checks for them explicitly.
4. **Transaction Restriction on `ALTER TYPE ... ADD VALUE` (`20261201000001`):**  
   Lines 6–7 (`ALTER TYPE public.issue_status ADD VALUE IF NOT EXISTS ...`) must not be combined inside a single manual transaction block with DML referencing `'UNDER_REVIEW'` or `'APPROVED'`. Run Migration 05 as its own statement batch.
5. **Security Gap Until Migrations 03, 05, 06 Complete:**  
   Right now, the 8 existing tables have **no triggers**, **no `is_admin()`**, and **likely no RLS policies** protecting them. Do **not** register users, upload files, or expose the live app until Migrations 02 through 06 have all completed cleanly.

---

## 5. Archived Recovery Sequence (Obsolete - Do Not Execute)

> The steps in this historical section cover only the earlier migrations and are not a
> current procedure. Do not execute them. The canonical file list now contains migrations
> 01-09; an existing hosted database requires its own inspected and approved recovery plan.

### Step 1: Read-Only Pre-Flight Verification (Run in Supabase SQL Editor)
Paste and run the consolidated read-only script at `supabase/diagnostics/production_preflight.sql` inside the Supabase SQL Editor. It executes only `SELECT` queries against system catalogs and returns one unified table with columns:

`check_category | object_name | status | details`

#### How to Interpret the `production_preflight.sql` Output

| Status | Meaning by Section | Exact Action |
| :--- | :--- | :--- |
| **`PASS`** | • Sections **1–4** (`Enums`, `Tables`, `Indexes`, `Columns & Constraints` for Migration 01): Migration 01 baseline object exists intact.<br>• Sections **9–10** (`Sequences`, `Readiness Probes`): Clean baseline with no conflicts. | Proceed; do **not** re-run Migration 01 `CREATE TYPE` statements. |
| **`MISSING`** | • **Normal / Expected** for objects belonging to **Migrations 02–06** (`Functions`, `Triggers`, `Policies`, `categories`, `campus_locations`, `profiles.is_active`, `issue_updates.is_internal`, `ticket_counters` RLS, `issue-attachments` bucket).<br>• **Action needed** only if a **Migration 01** table, column, constraint, or `idx_*` index shows `MISSING`. | • If Migration 01 items are all `PASS` and only Migrations 02–06 items are `MISSING`, skip Migration 01 and run **Steps 4–8** (Migrations 02 → 06).<br>• If any Migration 01 `idx_*` index or table is `MISSING`, complete **Step 2** first (lines 66–204 of `20261130000001_initial_schema.sql` only). |
| **`CONFLICT`** | • **Legacy objects** from `docs/DATABASE_DESIGN.md` (`protect_profile_role`, `log_issue_status_transition`, `tr_protect_profile_role`, `tr_log_issue_transition`, `ticket_number_seq`, or draft policies like `"Authorized users read issue images"`).<br>• **Pre-existing Migration 03/04 policy** (`CREATE POLICY` without `DROP POLICY IF EXISTS` would error if run verbatim).<br>• **Public `issue-attachments` bucket** (`public=TRUE` — fixed automatically by Migration 04 `ON CONFLICT DO UPDATE`). | **Stop before running Migrations 03–04 verbatim.**<br>• Drop any legacy draft triggers/functions/policies flagged in Sections 5, 7, or 9 (Step 3).<br>• If a Migration 03 or 04 policy already exists cleanly, either `DROP POLICY IF EXISTS "<name>"` before running that migration or skip only that already-present policy after verifying its definition. |

> **Tip:** To filter quickly to only issues needing attention in Supabase SQL Editor, verify that zero rows in Sections **1–4 (Migration 01)** are `MISSING` and zero rows anywhere are `CONFLICT` before starting Step 4.

### Step 2: Complete Any Missing Tail of Migration 01 (Only If Step 1 Shows Missing Indexes/Tables)
- If Step 1 confirms all 7 enums, 8 tables, and 13 `idx_*` indexes exist: **skip Migration 01 completely**.
- Only if any tables or `idx_*` indexes from `20261130000001_initial_schema.sql` are missing, run **lines 66–204 only** of `20261130000001_initial_schema.sql` (which use `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS`, skipping lines 1–64).

### Step 3: Resolve Any Stray `DATABASE_DESIGN.md` Policies (Only If Found in Step 1 Query #4)
- If Step 1 Query #4 finds zero CampusFix policies, skip this step.
- If Step 1 Query #4 reveals any draft policies from `docs/DATABASE_DESIGN.md` (such as `"Authorized users read issue images"` on `storage.objects`), drop **only** those legacy named policies (`DROP POLICY "<legacy_name>" ON <schema>.<table>;`) before Step 5/6 so they cannot weaken RLS.

### Step 4: Apply Migration 02 (`20261130000002_functions_and_triggers.sql`)
- Run `supabase/migrations/20261130000002_functions_and_triggers.sql` verbatim.
- Safe on existing tables (`CREATE OR REPLACE FUNCTION`, `DROP TRIGGER IF EXISTS ... CREATE TRIGGER`).

### Step 5: Apply Migration 03 (`20261130000003_row_level_security.sql`)
- Run `supabase/migrations/20261130000003_row_level_security.sql` verbatim (now safe because `is_admin()` is created at lines 22–33 and no conflicting `public` policies exist).

### Step 6: Apply Migration 04 (`20261130000004_storage_setup.sql`)
- Run `supabase/migrations/20261130000004_storage_setup.sql` verbatim (`ON CONFLICT (id) DO UPDATE` safely updates `'issue-attachments'` bucket settings, and the 3 `storage.objects` policies attach cleanly using `public.is_admin()`).

### Step 7: Apply Migration 05 (`20261201000001_catalogs_and_lifecycle.sql`)
- Run `supabase/migrations/20261201000001_catalogs_and_lifecycle.sql` verbatim as its own SQL Editor execution.
- Adds `'UNDER_REVIEW'` & `'APPROVED'`, adds `is_active` & `is_internal`, creates & seeds `categories` (8) & `campus_locations` (15), migrates `issues.category` to FK-backed `TEXT`, and updates triggers/RLS.

### Step 8: Apply Migration 06 (`20261201000002_security_hardening.sql`)
- Run `supabase/migrations/20261201000002_security_hardening.sql` verbatim.
- Enables RLS on `ticket_counters`, enforces `is_active = TRUE` in `is_admin()` & triggers, preserves signup metadata in `handle_new_user()`, and locks down `profiles_insert_policy` + `tr_protect_profile_insert_security`.

### Step 9: Post-Recovery Read-Only Verification

This entire section is archived and must not be used as a current recovery procedure. Its
SQL Editor examples are historical manual checks, not the current comprehensive verifier.
The current `supabase/diagnostics/verify_campusfix_recovery.sql` requires `psql` and cannot
be pasted into SQL Editor; follow `docs/TESTING.md` and the approved recovery plan instead.

Confirm final schema integrity in Supabase SQL Editor:
```sql
-- Expect 10 tables in public, all with rls_enabled = true
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;

-- Expect 8 categories and 15 campus_locations
SELECT (SELECT count(*) FROM public.categories) AS categories_count,
       (SELECT count(*) FROM public.campus_locations) AS locations_count;

-- Expect all 8 CampusFix public functions (plus any extension functions)
SELECT routine_name FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'generate_ticket_number', 'handle_new_user', 'is_admin',
    'log_issue_lifecycle_update', 'prevent_audit_tampering',
    'protect_issue_integrity', 'protect_profile_insert_security',
    'protect_profile_security'
  )
ORDER BY routine_name;

-- Expect 7 triggers (6 on public.* + on_auth_user_created on auth.users)
SELECT trigger_schema, event_object_table, trigger_name
FROM information_schema.triggers
WHERE trigger_schema IN ('public', 'auth')
  AND trigger_name IN (
    'tr_generate_ticket_number', 'on_auth_user_created',
    'tr_protect_profile_security', 'tr_protect_profile_insert_security',
    'tr_protect_issue_integrity', 'tr_log_issue_lifecycle', 'tr_prevent_audit_tampering'
  )
ORDER BY event_object_table, trigger_name;
```
> **Note if using Supabase CLI (`supabase db push`) instead of SQL Editor:** If `supabase_migrations.schema_migrations` does not yet record `20261130000001` after verifying Step 1, run `supabase migration repair --status applied 20261130000001` before `supabase db push` so the CLI skips `000001` and pushes `000002` through `20261201000002`.
