# CampusFix — Production Deployment Checklist

**Target Platform:** Next.js 15 (Vercel) + Supabase (PostgreSQL, Auth, Storage) + Google Gemini API (`@google/genai`)  
**Institution:** Kalvium  
**Status:** Pre-Migration / Pre-Deployment Preparation

---

## Phase A — Database Migration Planning (No Production SQL Is Authorized Here)

The canonical chronological sequence is all nine files:

1. `supabase/migrations/20261130000001_initial_schema.sql`
2. `supabase/migrations/20261130000002_functions_and_triggers.sql`
3. `supabase/migrations/20261130000003_row_level_security.sql`
4. `supabase/migrations/20261130000004_storage_setup.sql`
5. `supabase/migrations/20261201000001_catalogs_and_lifecycle.sql`
6. `supabase/migrations/20261201000002_security_hardening.sql`
7. `supabase/migrations/20261202000001_trigger_security_hardening.sql`
8. `supabase/migrations/20261202000002_production_authorization_and_retention.sql`
9. `supabase/migrations/20261202000003_campusfix_schema_recovery.sql`

Migrations 08 and 09 have different purposes: 08 is a forward corrective authorization,
lifecycle, retention, storage, and rate-limit migration requiring 01-07; 09 is a
compatibility/recovery migration for a confirmed partially initialized schema. Migration 09
must not be blindly replayed against an existing hosted database.

- [ ] For fresh local testing only, apply 01-09 to a disposable local database.
- [ ] For an existing hosted database, inspect its live schema and migration history without changing it; do not assume the fresh-install sequence applies.
- [ ] Take and validate a backup, test the reviewed SQL on an isolated copy, and obtain explicit production approval before any recovery.
- [ ] After any approved migration, run `supabase/diagnostics/verify_campusfix_recovery.sql` through `psql` with `ON_ERROR_STOP` enabled; it is not supported in Supabase SQL Editor. Review every assertion and block rollout on any `FAIL` or nonzero exit.
- [ ] Treat successful local migration and verification as local evidence only, not proof that production is safe to migrate.

See `docs/PRODUCTION_RECOVERY_EXECUTION_PLAN.md`, `docs/TESTING.md`, and `supabase/migrations/README.md` for the exact local command, verifier scope, and safety gates.

## Phase B — Supabase Auth & Security Advisor
- [ ] Enable **Email** provider with **Confirm email** ON.
- [ ] Set minimum password length to **8** characters (matches Zod `registerSchema`).
- [ ] Keep registration open to any valid email (no domain allowlist blocking student signups).
- [ ] Set **Site URL** to production URL (or `http://localhost:3000` for staging verification).
- [ ] Add **Redirect URLs**: `/auth/callback` and `/admin/register` for each environment in use (including local `http://localhost:3000`).
- [ ] Inspect **Supabase Security Advisor** and confirm zero un-RLS'd `public` tables and zero `function_search_path_mutable` warnings.

## Phase C — Initial Administrator Provisioning
- [ ] Create and verify the first user's Supabase Auth account and active `STUDENT` profile.
- [ ] Run the local, Git-ignored one-time bootstrap script using the secure procedure in `docs/ADMIN_PROVISIONING.md`; delete the script after verifying the resulting ADMIN profile.
- [ ] Use **Admin → User Account Administration → Invite an administrator** for additional administrator accounts. Invitation migration 10 must be reviewed and approved before applying.

## Phase D — Environment & Netlify Configuration
- [ ] Verify `.gitignore` excludes `.env.local` and no secrets exist in git history.
- [ ] Set all 5 environment variables in Netlify Site Configuration (Production, Deploy Previews, and Branch Deploys as appropriate):
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (Server-only, never `NEXT_PUBLIC_*`; do not retain bootstrap key in a shell/session longer than needed)
  - `GEMINI_API_KEY` (Server-only, never `NEXT_PUBLIC_*`)
  - `NEXT_PUBLIC_APP_URL` (`https://<production-domain>`)

## Phase E — Live Post-Deployment Smoke Test (Before User Launch)
- [ ] Student registers with email, confirms email via `/auth/callback`, verifies `role = 'STUDENT'` and `student_id_number`/`phone_number` persisted.
- [ ] Student submits complaint, uploads JPEG/PNG/WebP photo (<5 MB), verifies `CF-YYYY-XXXX` ticket and private signed image URL.
- [ ] Confirm anonymous access to storage object URL fails without signed token.
- [ ] Admin logs in, reviews Gemini advisory badge (or verifies graceful `UNAVAILABLE` fallback), transitions `REPORTED -> UNDER_REVIEW -> APPROVED -> ASSIGNED -> IN_PROGRESS -> RESOLVED` with resolution photo.
- [ ] Student receives notifications, verifies resolution, tests reopen within 7 days.
- [ ] Confirm non-admin cannot access `/admin/*` or `/api/admin/*` (`403` / redirect) and deactivated admin loses access.
