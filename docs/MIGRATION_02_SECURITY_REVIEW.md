# CampusFix — Migration 02 Security Review & Hardening Proposals

**Review Date:** 2026-12-02  
**Project Directory:** `/home/aakash11/Documents/Projects/CampusFix`  
**Files Reviewed:**
- `supabase/migrations/20261130000002_functions_and_triggers.sql`
- `supabase/migrations/20261130000003_row_level_security.sql`
- `supabase/migrations/20261201000001_catalogs_and_lifecycle.sql`
- `supabase/migrations/20261201000002_security_hardening.sql`
- `docs/PRODUCTION_RECOVERY_EXECUTION_PLAN.md`

> **Notice:** Read-only security audit only. No SQL was executed against Supabase, no existing migrations were modified, and `.env.local` was not accessed.
>
> **Historical review:** Findings and proposed migration placement below refer to an earlier
> migration state and are not current deployment instructions. Migrations 07-09 now exist;
> use `supabase/migrations/README.md` for the canonical nine-file order and
> `docs/PRODUCTION_RECOVERY_EXECUTION_PLAN.md` for recovery safety gates.

---

## 1. Executive Summary

Migration 02 (`20261130000002_functions_and_triggers.sql`) establishes core automation (`CF-YYYY-XXXX` ticket numbering, student-default signup profile creation, profile/issue integrity triggers, audit logging, and audit immutability). While later migrations (`20261201000001` and `20261201000002`) address several early gaps (`is_active = TRUE` admin checks, signup metadata preservation, `ticket_counters` RLS, and `profiles_insert_policy`), **this deep audit uncovered multiple remaining High and Medium security vulnerabilities** in the trigger layer—most critically:

1. **Fail-open trusted-caller detection** relying solely on `request.jwt.claim.role` (which can be empty on modern PostgREST v12 using `request.jwt.claims` JSON).
2. **Client-spoofable `ticket_number`** inside `generate_ticket_number()`.
3. **Unchecked sensitive columns** (`ticket_number`, `id`, `reporter_id`, `ai_*`, `photo_urls` on reopen, `resolution_photo_urls`, `resolved_at`, `created_at`) and `!=` instead of `IS DISTINCT FROM` in `protect_issue_integrity()`.
4. **`ON DELETE CASCADE` deadlock** between `issues`/`profiles` deletion and `tr_prevent_audit_tampering`.
5. **Missing `SET search_path`** on `prevent_audit_tampering()` and broad `PUBLIC` `EXECUTE` privileges on `public.is_admin()`.

---

## 2. Detailed Security Findings

### Finding F-01 — Fail-Open Trusted Execution Check (`request.jwt.claim.role` vs `request.jwt.claims`)
- **Severity:** **HIGH**
- **Location:**
  - `20261130000002_functions_and_triggers.sql`: `protect_profile_security()` (lines 80–82), `protect_issue_integrity()` (lines 128–130)
  - `20261201000001_catalogs_and_lifecycle.sql`: lines 113–115, 354–356
  - `20261201000002_security_hardening.sql`: lines 34–36, 77–79, 231–233
- **Relevant SQL:**
  ```sql
  IF auth.uid() IS NULL
     AND COALESCE(current_setting('request.jwt.claim.role', true), '') NOT IN ('anon', 'authenticated')
  THEN
    caller_is_admin := TRUE;
  ```
- **Exploit / Failure Scenario:**
  - Modern PostgREST (used in Supabase Cloud) sets the unified JSON GUC `request.jwt.claims` rather than always populating legacy `request.jwt.claim.role`. If `request.jwt.claim.role` is empty/unset during an `anon` request or an unauthenticated/sub-less JWT request (`auth.uid() IS NULL`), `COALESCE(..., '') NOT IN ('anon', 'authenticated')` evaluates to `TRUE` and **grants `caller_is_admin := TRUE`**.
  - Relying on the *absence* of `'anon'`/`'authenticated'` is fail-open; any future `anon` policy, custom role, or `SECURITY DEFINER` wrapper without `sub` would bypass profile/issue triggers.
- **Recommended Correction:**
  - Use a **fail-closed** helper `public.is_trusted_service_context()` that extracts the JWT role from **both** `request.jwt.claim.role` and `request.jwt.claims::jsonb->>'role'`, and returns `TRUE` **only** when:
    1. JWT role explicitly equals `'service_role'`, **OR**
    2. Both JWT GUCs are empty **and** `session_user` is a database superuser / owner (`postgres`, `supabase_admin`, or `rolsuper = true`, explicitly excluding PostgREST's `authenticator` `session_user`).
- **Placement:** **New additive recovery migration (`20261202000001_trigger_security_hardening.sql`)** (or before first live user traffic).

---

### Finding F-02 — Client Can Spoof `ticket_number` on `INSERT INTO issues`
- **Severity:** **HIGH**
- **Location:**
  - `20261130000002_functions_and_triggers.sql`: `generate_ticket_number()` (lines 6–30)
  - `20261130000003_row_level_security.sql`: `issues_insert_policy` (lines 83–92)
- **Relevant SQL:**
  ```sql
  IF NEW.ticket_number IS NULL OR NEW.ticket_number = '' THEN
    ...
    NEW.ticket_number := 'CF-' || current_yr::TEXT || '-' || lpad(seq_num::TEXT, 4, '0');
  END IF;
  ```
- **Exploit / Failure Scenario:**
  - `issues_insert_policy` does not restrict `ticket_number`. A student submitting `POST /rest/v1/issues` directly against Supabase PostgREST with `{"ticket_number": "CF-2026-0001"}` or `"SPOOFED-999"` bypasses the atomic counter (`NEW.ticket_number IS NOT NULL`), letting them forge arbitrary ticket numbers or cause future `UNIQUE(ticket_number)` collisions with legitimate counter-generated tickets.
- **Recommended Correction:**
  - Unconditionally generate `NEW.ticket_number` inside `generate_ticket_number()` on every `INSERT` (ignoring any client-supplied value, or allowing pre-set `ticket_number` **only** when `public.is_trusted_service_context()` is `TRUE`).
- **Placement:** **New additive recovery migration (`20261202000001_trigger_security_hardening.sql`)**.

---

### Finding F-03 — `protect_issue_integrity()` Misses Protected Columns & Uses Non-NULL-Safe `!=`
- **Severity:** **HIGH**
- **Location:**
  - `20261130000002_functions_and_triggers.sql`: `protect_issue_integrity()` (lines 160–170)
  - `20261201000001_catalogs_and_lifecycle.sql`: lines 377–388, 403–414
  - `20261201000002_security_hardening.sql`: lines 102–113, 129–140
- **Relevant SQL:**
  ```sql
  IF NEW.title != OLD.title OR
     NEW.description != OLD.description OR
     ...
     NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes THEN
  ```
- **Exploit / Failure Scenario:**
  - During either initial photo attachment (`status = 'REPORTED'`) or reopening (`status = 'RESOLVED' -> 'REOPENED'`), the student trigger **omits checks** for:
    - `id`, `ticket_number`, `reporter_id`, `coordinates`, `created_at`
    - `ai_suggested_category`, `ai_suggested_priority`, `ai_summary`, `ai_suggested_department`, `ai_status`
    - `resolution_photo_urls`, `resolved_at`, `reopened_at`
    - `photo_urls` during reopen (`Case B`) and `reopened_reason` during photo attach (`Case A`).
  - A student calling Supabase REST `PATCH /rest/v1/issues?id=eq.<id>` during reopen or while `REPORTED` can overwrite `ticket_number`, inject fake `ai_summary` / `ai_suggested_priority`, erase `resolution_photo_urls`, alter `resolved_at`, or tamper with `photo_urls` after initial creation.
  - Additionally, `NEW.col != OLD.col` returns `NULL` (falsy) if either side were `NULL`.
  - Also, `Case A` (`photo_urls`) does not validate the storage path format (`issues/<issue_id>/...`), allowing arbitrary strings into `photo_urls`.
- **Recommended Correction:**
  - Guard **all** immutable/admin-owned columns with `IS DISTINCT FROM` in both `Case A` and `Case B` (or reset/reject any change).
  - Validate that every element in `NEW.photo_urls` during `Case A` matches `'issues/' || OLD.id::text || '/%'` and `COALESCE(array_length(NEW.photo_urls, 1), 0) <= 3`.
  - In `Case B` (reopen), also verify `OLD.resolved_at IS NOT NULL` (or allow if `resolved_at` was set at resolution) and prevent modifying `photo_urls` or `resolution_photo_urls`.
- **Placement:** **New additive recovery migration (`20261202000001_trigger_security_hardening.sql`)**.

---

### Finding F-04 — `protect_profile_security()` & `protect_issue_integrity()` Lack `is_active = TRUE` in Migration 02
- **Severity:** **HIGH** *(already addressed in Migration 06, exposed if Migration 06 is skipped)*
- **Location:**
  - `20261130000002_functions_and_triggers.sql`: lines 83–86, 131–134
  - `20261130000003_row_level_security.sql`: `is_admin()` lines 29–32
- **Exploit / Failure Scenario:**
  - A deactivated administrator (`is_active = FALSE`) holding an unexpired JWT continues passing `role = 'ADMIN'` checks in `is_admin()`, `protect_profile_security()`, and `protect_issue_integrity()`, enabling direct PostgREST reads/mutations across all campus issues and profiles.
  - Note: Migration 02 cannot check `is_active` directly because `profiles.is_active` is created in Migration 05 (`20261201000001`).
- **Recommended Correction:**
  - Ensure Migration 06 (`20261201000002_security_hardening.sql`)—and the further hardened functions in Section 3—are applied **before** any users or traffic reach production.
  - Also upgrade `NEW.role != OLD.role`, `NEW.id != OLD.id`, `NEW.email != OLD.email`, `NEW.is_active != OLD.is_active` in `protect_profile_security()` to `IS DISTINCT FROM` and guard `created_at` consistently.
- **Placement:** **Migration 06** (already present for `is_active = TRUE`) + **Additive recovery migration** (for `IS DISTINCT FROM` and Finding F-01 integration).

---

### Finding F-05 — `tr_prevent_audit_tampering` Breaks `ON DELETE CASCADE` for Issues and Auth Users
- **Severity:** **MEDIUM**
- **Location:**
  - `20261130000001_initial_schema.sql`: `issue_updates.issue_id REFERENCES public.issues(id) ON DELETE CASCADE` (line 141)
  - `20261130000002_functions_and_triggers.sql`: `prevent_audit_tampering()` & `tr_prevent_audit_tampering` (lines 320–334)
- **Relevant SQL:**
  ```sql
  CREATE TRIGGER tr_prevent_audit_tampering
  BEFORE UPDATE OR DELETE ON public.issue_updates
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_tampering();
  ```
- **Exploit / Failure Scenario:**
  - `issues_delete_policy` (`000003` line 108) permits admins to delete an issue, and `profiles.id` / `issues.reporter_id` use `ON DELETE CASCADE`. Whenever an admin deletes an issue—or an operator deletes a user from Supabase Auth (`auth.users`) who has at least one `issue_updates` row—PostgreSQL cascades the `DELETE` to `public.issue_updates`, triggering `tr_prevent_audit_tampering` and **aborting the entire `DELETE` transaction**.
- **Recommended Correction:**
  - Keep `UPDATE` unconditionally blocked on `issue_updates`.
  - Keep direct `DELETE FROM public.issue_updates` blocked, **but** permit `DELETE` only when triggered via parent `issues` cascade (`IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.issues WHERE id = OLD.issue_id) THEN RETURN OLD; END IF;`—Wait: in PostgreSQL, parent row deletion happens *before* `AFTER` or *before* child `BEFORE DELETE` in FK cascade checks: specifically during `ON DELETE CASCADE`, the parent `issues` row has already been deleted from `public.issues`, whereas a direct `DELETE FROM public.issue_updates` still sees the parent row in `public.issues`!). Let's verify: in PG `ON DELETE CASCADE`, parent tuple is deleted first, then FK triggers fire `DELETE FROM child WHERE fk = ...`, so `NOT EXISTS (SELECT 1 FROM public.issues WHERE id = OLD.issue_id)` is `TRUE` during cascade and `FALSE` during direct `DELETE FROM issue_updates`!
- **Placement:** **New additive recovery migration (`20261202000001_trigger_security_hardening.sql`)**.

---

### Finding F-06 — Mutable `search_path` on `prevent_audit_tampering()` & Broad `EXECUTE` Grants on `is_admin()`
- **Severity:** **MEDIUM**
- **Location:**
  - `20261130000002_functions_and_triggers.sql`: `prevent_audit_tampering()` (lines 320–327)
  - `20261130000003_row_level_security.sql`: `is_admin()` (lines 22–33)
- **Exploit / Failure Scenario:**
  - `prevent_audit_tampering()` omits `SET search_path`, triggering Supabase Security Linter `0011_function_search_path_mutable`.
  - Default PostgreSQL function privileges grant `EXECUTE` to `PUBLIC` (`anon` + `authenticated`). Leaving `is_admin()` executable by `anon` lets unauthenticated clients probe `/rest/v1/rpc/is_admin`. Trigger functions should also revoke `EXECUTE` from `PUBLIC` (PostgreSQL only needs trigger ownership, not `PUBLIC` execute, to run triggers).
- **Recommended Correction:**
  - Add `SET search_path = public` to `prevent_audit_tampering()`.
  - `REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;`
  - Revoke `PUBLIC` execution on internal helper/trigger functions.
- **Placement:** **New additive recovery migration (`20261202000001_trigger_security_hardening.sql`)**.

---

### Finding F-07 — `handle_new_user()` Metadata & Audit Attribution When Service Role Acts (`auth.uid() IS NULL`)
- **Severity:** **LOW / MEDIUM**
- **Location:**
  - `20261130000002_functions_and_triggers.sql`: `handle_new_user()` (lines 39–59) and `log_issue_lifecycle_update()` (lines 233, 290)
  - `20261201000002_security_hardening.sql`: `handle_new_user()` (lines 166–204)
- **Exploit / Failure Scenario:**
  - In `000002`, `handle_new_user()` omits `student_id_number` and `phone_number` (already fixed in Migration 06 `20261201000002`).
  - Also in `handle_new_user()`, `ON CONFLICT (id) DO UPDATE` preserves `role` and `is_active` safely, **but** if `raw_user_meta_data` has an excessively long string or whitespace, trimming via `left(NULLIF(trim(...), ''), 100)` prevents check-length issues; also `department` metadata can be preserved if ever supplied.
  - In `log_issue_lifecycle_update()`, `COALESCE(current_actor, NEW.reporter_id)` attributes server/SQL-editor admin updates (`auth.uid() IS NULL`) to the student reporter (`NEW.reporter_id`) in `issue_updates.author_id`. Moreover, transitions directly to `ASSIGNED` without changing `assigned_department` produce a status audit entry without a status notification branch (`IF NEW.status = 'ASSIGNED'` is absent in lines 210–230 of `20261201000001`, relying solely on the `assigned_department` diff block).
- **Recommended Correction:**
  - Migration 06 already fixes signup metadata preservation; optionally add `NEW.status = 'ASSIGNED'` notification handling if `assigned_department` didn't change, and note that admin UI mutations always carry `auth.uid()` of the acting admin.
- **Placement:** **Migration 06** (signup metadata already fixed) + **Additive recovery migration** (lifecycle notification polish).

---

### Finding F-08 — `protect_profile_insert_security()` Should Also Guard `is_active`
- **Severity:** **LOW**
- **Location:**
  - `20261201000002_security_hardening.sql`: lines 224–245
- **Exploit / Failure Scenario:**
  - `protect_profile_insert_security()` checks `NEW.role != 'STUDENT'`, but does not check `NEW.is_active IS DISTINCT FROM TRUE` or use `IS DISTINCT FROM`.
- **Recommended Correction:**
  - Update condition to `IF NOT caller_is_admin AND (NEW.role IS DISTINCT FROM 'STUDENT' OR NEW.is_active IS DISTINCT FROM TRUE)` using the fail-closed `is_trusted_service_context()` helper.
- **Placement:** **New additive recovery migration (`20261202000001_trigger_security_hardening.sql`)**.

---

## 3. Corrected SQL Proposals (For Additive Recovery Migration `20261202000001_trigger_security_hardening.sql`)

> **Do not modify Migrations `01`–`06`.** Apply the SQL below as a **new additive migration `20261202000001_trigger_security_hardening.sql`** immediately after Migration 06 (before enabling live user traffic):

```sql
-- Proposed Additive Migration: 20261202000001_trigger_security_hardening.sql
-- DO NOT APPLY YET — Review & include in recovery sequence after Migration 06.

-- 1. FAIL-CLOSED TRUSTED SERVER / SERVICE-ROLE CONTEXT HELPER
CREATE OR REPLACE FUNCTION public.is_trusted_service_context()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_jwt_role TEXT;
  v_claims_raw TEXT;
BEGIN
  -- Read role claim from both legacy GUC and PostgREST v12 JSON claims GUC
  v_jwt_role := NULLIF(trim(current_setting('request.jwt.claim.role', true)), '');
  IF v_jwt_role IS NULL THEN
    v_claims_raw := NULLIF(trim(current_setting('request.jwt.claims', true)), '');
    IF v_claims_raw IS NOT NULL THEN
      v_jwt_role := NULLIF(trim(v_claims_raw::jsonb ->> 'role'), '');
    END IF;
  END IF;

  -- Explicitly trust Supabase service_role JWTs when no user sub is impersonated
  IF auth.uid() IS NULL AND v_jwt_role = 'service_role' THEN
    RETURN TRUE;
  END IF;

  -- Trust direct privileged DB connections (SQL Editor / migrations) ONLY when no JWT claims exist
  -- and session_user is postgres/supabase_admin/superuser (never PostgREST 'authenticator')
  IF auth.uid() IS NULL AND v_jwt_role IS NULL AND NULLIF(trim(current_setting('request.jwt.claims', true)), '') IS NULL THEN
    IF session_user IN ('postgres', 'supabase_admin')
       OR EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = session_user AND rolsuper = TRUE) THEN
      RETURN TRUE;
    END IF;
  END IF;

  RETURN FALSE;
END;
$$;

-- 2. LOCK DOWN FUNCTION EXECUTE GRANTS
REVOKE ALL ON FUNCTION public.is_trusted_service_context() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_trusted_service_context() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- 3. PREVENT CLIENT TICKET NUMBER SPOOFING IN generate_ticket_number()
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_yr INTEGER := EXTRACT(YEAR FROM (NOW() AT TIME ZONE 'UTC'))::INTEGER;
  seq_num BIGINT;
BEGIN
  -- Always generate ticket_number server-side unless trusted service context explicitly supplied one
  IF NOT public.is_trusted_service_context()
     OR NEW.ticket_number IS NULL
     OR trim(NEW.ticket_number) = '' THEN
    INSERT INTO public.ticket_counters (year, current_val)
    VALUES (current_yr, 1)
    ON CONFLICT (year) DO UPDATE
    SET current_val = public.ticket_counters.current_val + 1
    RETURNING current_val INTO seq_num;

    NEW.ticket_number := 'CF-' || current_yr::TEXT || '-' || lpad(seq_num::TEXT, 4, '0');
  END IF;

  RETURN NEW;
END;
$$;

-- 4. HARDENED PROFILE SECURITY TRIGGERS (INSERT + UPDATE)
CREATE OR REPLACE FUNCTION public.protect_profile_insert_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF public.is_trusted_service_context() THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    caller_is_admin := public.is_admin();
  END IF;

  IF NOT caller_is_admin AND (NEW.role IS DISTINCT FROM 'STUDENT' OR NEW.is_active IS DISTINCT FROM TRUE) THEN
    RAISE EXCEPTION 'Privilege Escalation Blocked: Direct insertion of privileged or inactive profiles is forbidden.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_profile_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF public.is_trusted_service_context() THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    caller_is_admin := public.is_admin();
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role AND NOT caller_is_admin THEN
    RAISE EXCEPTION 'Privilege Escalation Blocked: Unauthorized modification of user role.';
  END IF;

  IF NOT caller_is_admin THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Security Violation: Profile ID is immutable.';
    END IF;
    IF NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Security Violation: Email address must be updated through auth verification.';
    END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Security Violation: Account activation status can only be changed by administrators.';
    END IF;
    NEW.created_at := OLD.created_at;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- 5. HARDENED ISSUE INTEGRITY TRIGGER (NULL-SAFE & ALL PROTECTED COLUMNS GUARDED)
CREATE OR REPLACE FUNCTION public.protect_issue_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
  v_path TEXT;
BEGIN
  IF public.is_trusted_service_context() THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    caller_is_admin := public.is_admin();
  END IF;

  IF caller_is_admin THEN
    IF NEW.status = 'RESOLVED' AND OLD.status IS DISTINCT FROM 'RESOLVED' AND NEW.resolved_at IS NULL THEN
      NEW.resolved_at := NOW();
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF auth.uid() = OLD.reporter_id THEN
    -- Block tampering with ALL protected identity, AI, assignment, resolution, and timestamp fields
    IF NEW.id IS DISTINCT FROM OLD.id OR
       NEW.ticket_number IS DISTINCT FROM OLD.ticket_number OR
       NEW.reporter_id IS DISTINCT FROM OLD.reporter_id OR
       NEW.title IS DISTINCT FROM OLD.title OR
       NEW.description IS DISTINCT FROM OLD.description OR
       NEW.category IS DISTINCT FROM OLD.category OR
       NEW.priority IS DISTINCT FROM OLD.priority OR
       NEW.building IS DISTINCT FROM OLD.building OR
       NEW.floor IS DISTINCT FROM OLD.floor OR
       NEW.room_or_area IS DISTINCT FROM OLD.room_or_area OR
       NEW.coordinates IS DISTINCT FROM OLD.coordinates OR
       NEW.ai_suggested_category IS DISTINCT FROM OLD.ai_suggested_category OR
       NEW.ai_suggested_priority IS DISTINCT FROM OLD.ai_suggested_priority OR
       NEW.ai_summary IS DISTINCT FROM OLD.ai_summary OR
       NEW.ai_suggested_department IS DISTINCT FROM OLD.ai_suggested_department OR
       NEW.ai_status IS DISTINCT FROM OLD.ai_status OR
       NEW.assigned_department IS DISTINCT FROM OLD.assigned_department OR
       NEW.assigned_to_name IS DISTINCT FROM OLD.assigned_to_name OR
       NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes OR
       NEW.resolution_photo_urls IS DISTINCT FROM OLD.resolution_photo_urls OR
       NEW.resolved_at IS DISTINCT FROM OLD.resolved_at OR
       NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Tampering Blocked: Students cannot modify protected issue fields or administrative metadata.';
    END IF;

    -- Case A: Attaching defect photo paths right after submission while status = REPORTED
    IF OLD.status = 'REPORTED' AND NEW.status = 'REPORTED' AND NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
      IF NEW.reopened_at IS DISTINCT FROM OLD.reopened_at
         OR NEW.reopened_reason IS DISTINCT FROM OLD.reopened_reason THEN
        RAISE EXCEPTION 'Tampering Blocked: Reopen fields cannot be set on REPORTED tickets.';
      END IF;
      IF COALESCE(array_length(NEW.photo_urls, 1), 0) > 3 THEN
        RAISE EXCEPTION 'Photo Limit Exceeded: Maximum 3 attachments per issue.';
      END IF;
      FOREACH v_path IN ARRAY COALESCE(NEW.photo_urls, '{}'::TEXT[]) LOOP
        IF v_path NOT LIKE ('issues/' || OLD.id::TEXT || '/%') THEN
          RAISE EXCEPTION 'Invalid Attachment Path: Photos must reside under issues/%/.', OLD.id;
        END IF;
      END LOOP;
      NEW.updated_at := NOW();
      RETURN NEW;
    END IF;

    -- Case B: Reopening a resolved report within 7 days
    IF OLD.status = 'RESOLVED' AND NEW.status = 'REOPENED' THEN
      IF NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
        RAISE EXCEPTION 'Tampering Blocked: Defect attachments cannot be altered during reopen.';
      END IF;
      IF NEW.reopened_reason IS NULL OR char_length(trim(NEW.reopened_reason)) < 5 THEN
        RAISE EXCEPTION 'A detailed justification (minimum 5 characters) is required to reopen a resolved report.';
      END IF;
      IF OLD.resolved_at IS NOT NULL AND (NOW() - OLD.resolved_at) > INTERVAL '7 days' THEN
        RAISE EXCEPTION 'Reopen Window Expired: Reports may only be reopened within 7 days of resolution.';
      END IF;

      NEW.reopened_at := NOW();
      NEW.updated_at := NOW();
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Unauthorized: Students can only attach initial photos or reopen eligible resolved tickets.';
  END IF;

  RAISE EXCEPTION 'Unauthorized: Only active campus administrators may update this issue.';
END;
$$;

-- 6. SAFE AUDIT IMMUTABILITY (FIXED search_path + ALLOWS PARENT ON DELETE CASCADE ONLY)
CREATE OR REPLACE FUNCTION public.prevent_audit_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.issues WHERE id = OLD.issue_id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Security Policy: Audit history entries in issue_updates are permanently immutable.';
END;
$$;
```

---

## 4. GO / NO-GO Recommendation for Executing Migration 02

**Recommendation: `NO-GO` for treating Migration 02 (`+` Migrations 03–06) as final without the additive hardening fixes above; `CONDITIONAL GO` ONLY if Migration 02 is executed alongside `03` → `04` → `05` → `06` AND immediately followed by the additive trigger-hardening migration (`20261202000001_trigger_security_hardening.sql`) before opening the database to live user traffic.**

- **Why not plain GO?** Because Findings **F-01** (fail-open `request.jwt.claim.role` check under PostgREST v12), **F-02** (`ticket_number` spoofing on insert), **F-03** (unguarded `ai_*`, `ticket_number`, `resolution_photo_urls`, `resolved_at`, `photo_urls`, and `!=` checks in `protect_issue_integrity()`), and **F-05** (`ON DELETE CASCADE` blocked by `tr_prevent_audit_tampering`) remain present even after Migration 06.
- **Next safe step (when authorized):** Review and save the proposed `20261202000001_trigger_security_hardening.sql`, test all security scenarios locally, and then run `02` → `03` → `04` → `05` → `06` → `20261202000001` sequentially before live user registration.
