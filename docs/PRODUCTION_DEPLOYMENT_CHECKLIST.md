# CampusFix — Production Deployment Checklist

**Target Platform:** Next.js 15 (Vercel) + Supabase (PostgreSQL, Auth, Storage) + Google Gemini API (`@google/genai`)  
**Institution:** Kalvium  
**Status:** Pre-Migration / Pre-Deployment Preparation

---

## Phase A — Database Recovery & Hardening (Supabase SQL Editor)
- [ ] Capture pre-migration Supabase backup/snapshot.
- [ ] Run `supabase/diagnostics/production_preflight.sql` (read-only) and confirm zero `CONFLICT` rows and all Migration 01 objects `PASS`.
- [ ] Skip Migration 01 (`20261130000001_initial_schema.sql`).
- [ ] Execute Migration 02 (`20261130000002_functions_and_triggers.sql`) and verify 6 functions + 6 triggers.
- [ ] Execute Migration 03 (`20261130000003_row_level_security.sql`) and verify 17 policies + `authenticated` table grants.
- [ ] Execute Migration 04 (`20261130000004_storage_setup.sql`) and verify private bucket `issue-attachments` + 3 `storage.objects` policies.
- [ ] Execute Migration 05 (`20261201000001_catalogs_and_lifecycle.sql`) and verify `UNDER_REVIEW`/`APPROVED`, 8 `categories`, 15 `campus_locations`.
- [ ] Execute Migration 06 (`20261201000002_security_hardening.sql`) and verify `ticket_counters` RLS + `is_active` enforcement.
- [ ] Execute Migration 07 (`20261202000001_trigger_security_hardening.sql`) and verify fail-closed context + locked-down `PUBLIC`/`anon` function grants.

## Phase B — Supabase Auth & Security Advisor
- [ ] Enable **Email** provider with **Confirm email** ON.
- [ ] Set minimum password length to **8** characters (matches Zod `registerSchema`).
- [ ] Keep registration open to any valid email (no domain allowlist blocking student signups).
- [ ] Set **Site URL** to production URL (or `http://localhost:3000` for staging verification).
- [ ] Add **Redirect URLs**: `https://<production-domain>/auth/callback` (and `http://localhost:3000/auth/callback` for dev).
- [ ] Inspect **Supabase Security Advisor** and confirm zero un-RLS'd `public` tables and zero `function_search_path_mutable` warnings.

## Phase C — Initial Administrator Provisioning
- [ ] Run `node scripts/provision-admin.mjs --email <admin-email> --password "<strong-password>" --name "<director-name>"` after all migrations complete.
- [ ] Confirm in Supabase Table Editor that the provisioned profile has `role = 'ADMIN'` and `is_active = TRUE`.

## Phase D — Environment & Vercel Configuration
- [ ] Verify `.gitignore` excludes `.env.local` and no secrets exist in git history.
- [ ] Set all 5 environment variables in Vercel Project Settings (Production & Preview):
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (Server-only, never `NEXT_PUBLIC_*`)
  - `GEMINI_API_KEY` (Server-only, never `NEXT_PUBLIC_*`)
  - `NEXT_PUBLIC_APP_URL` (`https://<production-domain>`)

## Phase E — Live Post-Deployment Smoke Test (Before User Launch)
- [ ] Student registers with email, confirms email via `/auth/callback`, verifies `role = 'STUDENT'` and `student_id_number`/`phone_number` persisted.
- [ ] Student submits complaint, uploads JPEG/PNG/WebP photo (<5 MB), verifies `CF-YYYY-XXXX` ticket and private signed image URL.
- [ ] Confirm anonymous access to storage object URL fails without signed token.
- [ ] Admin logs in, reviews Gemini advisory badge (or verifies graceful `UNAVAILABLE` fallback), transitions `REPORTED -> UNDER_REVIEW -> APPROVED -> ASSIGNED -> IN_PROGRESS -> RESOLVED` with resolution photo.
- [ ] Student receives notifications, verifies resolution, tests reopen within 7 days.
- [ ] Confirm non-admin cannot access `/admin/*` or `/api/admin/*` (`403` / redirect) and deactivated admin loses access.
