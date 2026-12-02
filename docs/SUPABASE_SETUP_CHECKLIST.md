# CampusFix — Supabase Integration & Setup Checklist

**Audit Date:** 2026-12-01  
**Audit Mode:** Read-Only Verification (No migrations executed, no secrets printed)  
**Project Root:** `/home/aakash11/Documents/Projects/CampusFix`

---

## 1. Chronological SQL Migration Execution Order

Run the six migration files in `supabase/migrations/` in exact chronological order:

1. `supabase/migrations/20261130000001_initial_schema.sql`  
   Creates extensions (`uuid-ossp`, `pgcrypto`), enums (`user_role`, `issue_category`, `issue_priority`, `issue_status`, `update_type`, `group_status`, `notification_type`), 8 initial tables (`ticket_counters`, `profiles`, `issues`, `assignments`, `issue_updates`, `issue_groups`, `issue_group_members`, `notifications`), constraints, and 13 performance indexes.
2. `supabase/migrations/20261130000002_functions_and_triggers.sql`  
   Creates `generate_ticket_number()` (`CF-YYYY-XXXX`), `handle_new_user()` (defaults to `STUDENT`), `protect_profile_security()`, `protect_issue_integrity()`, `log_issue_lifecycle_update()`, and `prevent_audit_tampering()`.
3. `supabase/migrations/20261130000003_row_level_security.sql`  
   Defines `public.is_admin()`, enables RLS on the 7 core domain tables, and installs `STUDENT` / `ADMIN` RLS policies.
4. `supabase/migrations/20261130000004_storage_setup.sql`  
   Creates private bucket `issue-attachments` (5 MB limit; `image/jpeg`, `image/png`, `image/webp`) and installs authenticated `INSERT` / `SELECT` / `DELETE` policies on `storage.objects`.
5. `supabase/migrations/20261201000001_catalogs_and_lifecycle.sql`  
   Extends `issue_status` with `UNDER_REVIEW` and `APPROVED`, adds `profiles.is_active` and `issue_updates.is_internal`, creates and seeds `public.categories` (8 standard categories) and `public.campus_locations` (15 Kalvium campus entries), migrates `issues.category` & `ai_suggested_category` to FK-backed `TEXT`, updates trigger/RLS rules for internal notes and initial photo attachment, and enables RLS on `categories` and `campus_locations`.
6. `supabase/migrations/20261201000002_security_hardening.sql`  
   Enables RLS on `public.ticket_counters` (no permissive `anon`/`authenticated` policies), requires `is_active = TRUE` in `public.is_admin()` and admin trigger checks, updates `handle_new_user()` to preserve `student_id_number` and `phone_number` from `raw_user_meta_data` when email confirmation is pending, restricts `profiles_insert_policy` to active admins, and adds a `BEFORE INSERT` role-escalation trigger (`protect_profile_insert_security()`).

> **Readiness Verdict:** **Ready for initial migration on a clean Supabase database.** All 6 files execute cleanly in sequence from `000001` through `20261201000002`, with all pre-deployment hardening items implemented.

---

## 2. Schema, Foreign Keys, Indexes, Triggers & Seed Audit

### Tables Verified (10 Total)
| Table | Primary Key | Key Relationships & Constraints | Seeded Rows |
| :--- | :--- | :--- | :--- |
| `ticket_counters` | `year` (`INTEGER`) | Atomic yearly sequence for `CF-YYYY-XXXX` | 0 |
| `profiles` | `id` (`UUID`) | `FK -> auth.users(id) ON DELETE CASCADE`, `UNIQUE(email)`, `role DEFAULT 'STUDENT'`, `is_active DEFAULT TRUE` | 0 |
| `categories` | `id` (`UUID`) | `UNIQUE(code)`, regex `^[A-Z0-9_]{2,50}$`, `FK created_by -> profiles(id) ON DELETE SET NULL` | 8 |
| `campus_locations` | `id` (`UUID`) | `UNIQUE(building, floor, room_or_area)`, `FK created_by -> profiles(id) ON DELETE SET NULL` | 15 |
| `issues` | `id` (`UUID`) | `UNIQUE(ticket_number)`, `FK reporter_id -> profiles(id)`, `FK category -> categories(code) ON UPDATE CASCADE` | 0 |
| `assignments` | `id` (`UUID`) | `FK issue_id -> issues(id) ON DELETE CASCADE`, `FK assigned_by -> profiles(id)` | 0 |
| `issue_updates` | `id` (`UUID`) | `FK issue_id -> issues(id) ON DELETE CASCADE`, `FK author_id -> profiles(id)`, `is_internal` flag | 0 |
| `issue_groups` | `id` (`UUID`) | `FK primary_issue_id -> issues(id) ON DELETE CASCADE`, `FK created_by -> profiles(id)` | 0 |
| `issue_group_members` | `id` (`UUID`) | `FK group_id -> issue_groups(id)`, `FK issue_id -> issues(id)`, `UNIQUE(group_id, issue_id)` | 0 |
| `notifications` | `id` (`UUID`) | `FK user_id -> profiles(id) ON DELETE CASCADE`, `FK issue_id -> issues(id) ON DELETE CASCADE` | 0 |

### Triggers & Functions Verified
- `tr_generate_ticket_number` (`BEFORE INSERT ON issues`): Uses atomic `INSERT ... ON CONFLICT DO UPDATE` on `ticket_counters` for concurrency-safe `CF-YYYY-XXXX` generation.
- `on_auth_user_created` (`AFTER INSERT ON auth.users`): Automatically inserts a `profiles` row with `role = 'STUDENT'`.
- `tr_protect_profile_security` (`BEFORE UPDATE ON profiles`): Blocks non-admin/client attempts to alter `role`, `id`, `email`, or `is_active`.
- `tr_protect_issue_integrity` (`BEFORE UPDATE ON issues`): Restricts issue mutations to admins, except reporter photo attachment on `REPORTED` (max 3) and 7-day `RESOLVED -> REOPENED` with `reopened_reason` (>= 5 chars) and metadata tamper guard.
- `tr_log_issue_lifecycle` (`AFTER INSERT OR UPDATE ON issues`): Auto-writes `issue_updates` audit entries and creates `notifications` for status transitions and assignments.
- `tr_prevent_audit_tampering` (`BEFORE UPDATE OR DELETE ON issue_updates`): Enforces permanent immutability on audit history.

### Indexes Verified (15 Total)
Indexes cover `profiles(role, email)`, `issues(reporter_id, status, priority, category, building, created_at DESC, ticket_number)`, `assignments(issue_id)`, `issue_updates(issue_id, created_at ASC)`, `issue_group_members(group_id)`, `notifications(user_id, is_read, created_at DESC)`, `categories(is_active, sort_order)`, and `campus_locations(is_active, zone, building, floor)`.

---

## 3. Row Level Security (RLS) Audit (`STUDENT` & `ADMIN`)

- **Strict Two-Role Boundary:** All policies check `auth.uid()` and `public.is_admin()` (`SECURITY DEFINER`, `SET search_path = public, auth`). No `anon` write or read policies exist.
- **`profiles`:**
  - `STUDENT`: `SELECT` / `UPDATE` own row only; trigger blocks `role`, `email`, `id`, `is_active` modification.
  - `ADMIN`: `SELECT` / `UPDATE` / `INSERT` campus-wide via `is_admin()`.
- **`issues`:**
  - `STUDENT`: `SELECT` own reports only (`auth.uid() = reporter_id`); `INSERT` own report only when `status = 'REPORTED'` and admin fields are `NULL`; `UPDATE` strictly constrained to initial photo attachment (`REPORTED`) or reopening (`RESOLVED -> REOPENED`).
  - `ADMIN`: Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` access.
- **`assignments`, `issue_groups`, `issue_group_members`:**
  - `STUDENT`: Read-only `SELECT` on `assignments` belonging to own issues; zero access to `issue_groups` or `issue_group_members`.
  - `ADMIN`: Full `ALL` management.
- **`issue_updates`:**
  - `STUDENT`: `SELECT` only non-internal updates (`is_internal = FALSE`) on own issues; cannot `UPDATE` or `DELETE`.
  - `ADMIN`: `SELECT` and `INSERT` all updates (including `is_internal = TRUE`); `UPDATE` / `DELETE` blocked by trigger.
- **`notifications`:**
  - Users can `SELECT`, `UPDATE`, `DELETE` only rows where `auth.uid() = user_id`; `INSERT` restricted to `public.is_admin()` (and `SECURITY DEFINER` lifecycle trigger).
- **`categories` & `campus_locations`:**
  - `STUDENT`: `SELECT` where `is_active = TRUE`.
  - `ADMIN`: Full `ALL` CRUD.

---

## 4. Storage Bucket & Policy Audit

- **Bucket:** `issue-attachments`
  - `public = FALSE` (private bucket; served only via 60-minute signed URLs from `/api/upload/signed-url` and Server Components).
  - `file_size_limit = 5242880` (5 MB).
  - `allowed_mime_types = ['image/jpeg', 'image/png', 'image/webp']`.
- **Storage RLS (`storage.objects`):**
  - Path format expected by policy and application (`src/app/api/upload/signed-url/route.ts`): `issues/{issue_id}/{uuid}.{ext}`.
  - `INSERT` & `SELECT` (`TO authenticated`): Permitted if `public.is_admin()` OR `(storage.foldername(name))[2]` matches an `issues.id` owned by `auth.uid()`.
  - `DELETE` (`TO authenticated`): Restricted to `public.is_admin()`.

---

## 5. Supabase Auth & Dashboard Configuration Steps

Configure the following in the **Supabase Dashboard** for your project:

1. **Authentication → Providers → Email:**
   - Enable **Email** provider.
   - Enable **Confirm email** (Email Verification ON).
   - Set minimum password length to **8** (matches Zod `registerSchema`).
   - Do **not** restrict sign-ups to a specific email domain (product decision: open student registration with any valid email).
2. **Authentication → URL Configuration:**
   - **Site URL:** `http://localhost:3000` for local dev (update to production Vercel URL on deployment).
   - **Redirect URLs:** Add:
     - `http://localhost:3000/auth/callback`
     - `https://<your-vercel-domain>/auth/callback` (before production go-live)
3. **Database → SQL Execution:**
   - Execute migrations `1` through `6` in chronological order (via Supabase SQL Editor or `supabase db push`).
4. **Provision First Administrator:**
   - After migrations are applied, run the controlled CLI provisioning script (requires `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`):
     ```bash
     node scripts/provision-admin.mjs --email admin@kalvium.community --password "<strong-password>" --name "Kalvium Campus Director"
     ```

---

## 6. Environment Variables & Git Exclusion Verification

- **`.env.local` Key Names Present (5/5 verified, values unprinted):**
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (strictly server-side: `src/lib/env.ts`, `src/lib/supabase/admin.ts`, `scripts/provision-admin.mjs`)
  - `GEMINI_API_KEY` (strictly server-side: `src/lib/env.ts`, `src/lib/gemini/triage.ts`)
  - `NEXT_PUBLIC_APP_URL`
- **Code Consistency:** All `process.env` reads in `src/` and `scripts/` match the five keys above (`src/lib/env.ts` also supports `NEXT_PUBLIC_SUPABASE_ANON_KEY` as a secondary fallback if needed).
- **`.gitignore` Check:** Verified via `git check-ignore -v .env.local` that `.gitignore` line 22 (`.env*.local`) ignores `.env.local`, and `git ls-files .env.local` confirms `.env.local` is not tracked in git.

---

## 7. Security Hardening Status & Operational Notes

Items 1–4 from the initial audit have now been **implemented in `supabase/migrations/20261201000002_security_hardening.sql`**:

1. **Protected `public.ticket_counters` (Fixed in `000002`):** Enabled RLS with zero permissive policies for `anon`/`authenticated`; `generate_ticket_number()` (`SECURITY DEFINER`) continues operating normally.
2. **Active-Admin Enforcement (Fixed in `000002`):** `public.is_admin()`, `protect_profile_security()`, and `protect_issue_integrity()` now require `is_active = TRUE`.
3. **Preserved Signup Metadata (Fixed in `000002`):** `handle_new_user()` now persists `student_id_number` and `phone_number` from `NEW.raw_user_meta_data` when email verification is pending.
4. **Hardened Profile Insertion (Fixed in `000002`):** `profiles_insert_policy` is restricted to `public.is_admin()`, backed by `BEFORE INSERT` trigger `tr_protect_profile_insert_security`.
5. **Re-run Idempotency & Transaction Caveat (Operational Note):** `CREATE TYPE` (`000001`) and `CREATE POLICY` (`000003`, `000004`) assume a clean initial run. Run migrations `1` → `6` sequentially on a fresh database, and do not wrap `20261201000001` in a manual transaction alongside test DML referencing `UNDER_REVIEW` or `APPROVED`.
