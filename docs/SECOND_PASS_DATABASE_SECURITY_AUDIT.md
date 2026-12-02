# CampusFix — Second-Pass Database & Application Security Audit

**Audit Date:** 2026-12-02  
**Project Directory:** `/home/aakash11/Documents/Projects/CampusFix`  
**Scope:** End-to-end review of Migrations `01`–`06`, new additive hardening migration `20261202000001_trigger_security_hardening.sql`, RLS policies, private storage upload/view endpoints, and Next.js API/auth integration.

> **Historical review:** This audit covers an earlier migration state and is not a current
> migration runbook or production assessment. Migrations 08 and 09 are also present now.
> See `supabase/migrations/README.md` for the canonical nine-file order and
> `docs/PRODUCTION_RECOVERY_EXECUTION_PLAN.md` for current recovery safety gates.

---

## 1. Evidence Classification

| Evidence Class | Basis |
| :--- | :--- |
| **Confirmed Repository Facts** | Directly verified in `supabase/migrations/*`, `src/app/api/*`, `src/lib/*`, `src/components/*`. |
| **Previously Observed Production Facts** | User-provided output from `supabase/diagnostics/production_preflight.sql`: 8 tables, 7 baseline enums, 13 indexes, RLS enabled on all 8 tables (including `ticket_counters`), 0 functions/triggers/policies/bucket/M05 catalogs, ~0 rows. |
| **Local Test Results** | Executed in isolated local Docker PostgreSQL 17 (`campusfix_recovery_sim` with mocked `auth`/`storage` schemas), Vitest, ESLint, `tsc`, Playwright (`channel: 'chrome'`), and `next build`. |
| **Unverified Against Live Cloud** | Live Supabase Auth email delivery, live `supabase_storage_admin` `storage.objects` policy ownership, Supavisor connection pooling under load, and live Gemini API round-trips. |

---

## 2. Second-Pass Findings & Resolutions

### F-01 (HIGH) — Fail-Open Trusted Execution Context (`request.jwt.claim.role` vs `request.jwt.claims`)
- **Problem in Migrations `02`, `05`, `06`:** Triggers evaluated `auth.uid() IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') NOT IN ('anon', 'authenticated')`. On PostgREST v12 (unified JSON `request.jwt.claims`), legacy `request.jwt.claim.role` can be unset, causing empty string `''` to satisfy `NOT IN ('anon', 'authenticated')` and grant `caller_is_admin := TRUE` fail-open.
- **Resolution (`20261202000001`):** Replaced with fail-closed `public.is_trusted_service_context()` checking both `request.jwt.claim.role` and `request.jwt.claims::jsonb->>'role'` (catching malformed JSON fail-closed), returning `TRUE` only for explicit `service_role` JWTs with `auth.uid() IS NULL` or direct `postgres`/`supabase_admin`/superuser SQL sessions with empty JWT claims (never `authenticator`).
- **Verification:** Verified locally in SQL Test 13 (`PASS`).

### F-02 (HIGH) — Client-Supplied `ticket_number` Spoofing on `INSERT INTO issues`
- **Problem in Migration `02` / `03`:** `generate_ticket_number()` checked `IF NEW.ticket_number IS NULL OR NEW.ticket_number = ''`, and `issues_insert_policy` did not constrain `ticket_number`. A direct PostgREST `INSERT` supplying `ticket_number` bypassed the counter.
- **Resolution (`20261202000001`):** `generate_ticket_number()` now unconditionally generates `CF-YYYY-XXXX` for all non-trusted inserts (`NOT public.is_trusted_service_context()`).
- **Verification:** Verified locally in SQL Test 14 (`PASS` — `'SPOOFED-9999'` overwritten with `'CF-2026-0004'`).

### F-03 (HIGH) — Student REST `INSERT` Field Injection on `public.issues`
- **Problem in Migration `03`:** `issues_insert_policy` checked `status`, `assigned_*`, and `resolution_notes`, leaving `ai_*`, `ai_status`, `resolution_photo_urls`, `resolved_at`, `reopened_*`, and `photo_urls` unguarded at insert time.
- **Resolution (`20261202000001`):** Added `BEFORE INSERT` trigger `tr_protect_issue_insert_integrity` (`protect_issue_insert_integrity()`) enforcing clean initial defaults (`status = 'REPORTED'`, `ai_status = 'PENDING'`, null AI/resolution fields, empty `photo_urls`) for non-admin/non-trusted inserts.
- **Verification:** Verified locally in SQL Test 14 (`PASS`).

### F-04 (HIGH) — Unchecked Columns & Non-NULL-Safe `!=` in `protect_issue_integrity()` + Stale `resolved_at` on Re-Resolution
- **Problem in Migrations `02`, `05`, `06`:** Student update paths used `!=` and omitted guards on `id`, `ticket_number`, `reporter_id`, `coordinates`, `ai_*`, `resolution_photo_urls`, `resolved_at`, `created_at`, and `photo_urls` (during reopen); `Case A` (`photo_urls`) did not reject path traversal (`..`). Additionally, `resolved_at` only updated `IF NEW.resolved_at IS NULL`, leaving an old `resolved_at` when an admin re-resolved a `REOPENED` ticket.
- **Resolution (`20261202000001` & API routes):**
  - Updated `protect_issue_integrity()` to guard all protected columns with `IS DISTINCT FROM`, enforce `^issues/<id>/[A-Za-z0-9._-]+$` regex without `..` in `Case A`, preserve `photo_urls` in `Case B`, and refresh `resolved_at := clock_timestamp()` whenever transitioning into `RESOLVED` without an explicit newer timestamp.
  - Updated `src/app/api/upload/signed-url/route.ts` and `src/app/api/issues/[id]/attachments/route.ts` with matching single-segment filename regex validation (`^[A-Za-z0-9._-]+$`, no `..`).
- **Verification:** Verified locally in SQL Tests 15 & 16 (`PASS`).

### F-05 (MEDIUM) — `tr_prevent_audit_tampering` Blocking Parent `ON DELETE CASCADE`
- **Problem in Migration `02`:** Unconditional `BEFORE DELETE ON issue_updates` aborted `DELETE FROM issues` (permitted by `issues_delete_policy`) and `auth.users` cascades.
- **Resolution (`20261202000001`):** `prevent_audit_tampering()` now blocks `UPDATE` and direct `DELETE` while permitting `DELETE` strictly when the parent `issues` row no longer exists (`NOT EXISTS (SELECT 1 FROM public.issues WHERE id = OLD.issue_id)`).
- **Verification:** Verified locally in SQL Test 17 (`PASS`).

### F-06 (MEDIUM) — Function `search_path` & `PUBLIC` / `authenticated` Execute Privileges
- **Problem in Migrations `02`, `03`, `06`:** `prevent_audit_tampering()` lacked `SET search_path`; default PostgreSQL privileges exposed helper/trigger functions to `PUBLIC`/`anon` (note: `REVOKE ... FROM PUBLIC` alone does not strip explicit `authenticated` grants).
- **Resolution (`20261202000001`):** Added `SET search_path = public` to `prevent_audit_tampering()`, revoked `PUBLIC, anon, authenticated` from internal helpers and triggers, granted `is_admin()` only to `authenticated, service_role`, and granted `is_trusted_service_context()` only to `service_role`.
- **Verification:** Verified locally in SQL Test 13 (`PASS`).

### F-07 (LOW) — `ASSIGNED` Status Transition Without Department Change Missed Notification
- **Problem in Migrations `02`, `05`:** If an admin transitioned an issue to `ASSIGNED` without modifying `assigned_department` or `assigned_to_name`, no `NEW_ASSIGNMENT` notification was dispatched.
- **Resolution (`20261202000001`):** Added `ELSIF NEW.status = 'ASSIGNED' AND NOT dept_or_lead_changed` notification branch in `log_issue_lifecycle_update()`.
- **Verification:** Verified locally in SQL Test 18 (`PASS`).

---

## 3. Remaining Unverified / Cloud-Dependent Items

1. **Hosted Supabase `storage.objects` policy ownership (`42501`):** Cannot be tested until Migration 04 runs in live Supabase SQL Editor (fallback via Dashboard Storage UI documented).
2. **HTTP-level Storage 5 MB / MIME enforcement:** Local mock `storage.objects` does not run Supabase Storage API gateway; live upload limits must be tested once migrations are applied.
3. **Live Supabase Auth email verification & PKCE callback (`/auth/callback`):** Requires live Supabase project SMTP/Auth settings.
4. **Live Gemini API (`GEMINI_API_KEY`) & Supavisor pooling behavior:** Requires live cloud credentials.
