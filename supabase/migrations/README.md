# CampusFix Supabase Migrations

This directory contains the versioned PostgreSQL schema, security triggers, Row Level Security (RLS), private storage setup, catalog extensions, and hardening migrations for CampusFix.

## Prerequisites
- PostgreSQL 15+ / Supabase Cloud project.
- Execute migrations in the **Supabase Dashboard SQL Editor** (or via `supabase db push` with matching migration history) using a privileged database role (`postgres`).
- Never modify Migrations `01`–`06` (`20261130000001` through `20261201000002`); all subsequent adjustments are strictly additive.

## Migration Files & Execution Order

### Fresh Empty Database
Run all seven migrations sequentially:
1. `20261130000001_initial_schema.sql` — Extensions, 7 baseline enums, 8 initial tables, constraints, and 13 indexes.
2. `20261130000002_functions_and_triggers.sql` — Atomic ticket generation, signup trigger, profile/issue integrity triggers, audit logger, and audit immutability.
3. `20261130000003_row_level_security.sql` — `is_admin()` helper and initial RLS policies on the 7 core domain tables.
4. `20261130000004_storage_setup.sql` — Private bucket `issue-attachments` (5 MB; JPEG/PNG/WebP) and `storage.objects` policies.
5. `20261201000001_catalogs_and_lifecycle.sql` — Adds `UNDER_REVIEW` & `APPROVED`, `profiles.is_active`, `issue_updates.is_internal`, `categories` (8 seeded rows), `campus_locations` (15 seeded rows), and FK-backed `issues.category`. *(Execute as its own autocommitted run—never wrap `ALTER TYPE ... ADD VALUE` with DML referencing the new enum labels in a single manual transaction.)*
6. `20261201000002_security_hardening.sql` — Enables RLS on `ticket_counters`, requires `is_active = TRUE` for admin checks, preserves signup metadata in `handle_new_user()`, and locks down `profiles_insert_policy`.
7. `20261202000001_trigger_security_hardening.sql` — Replaces trusted-context check with fail-closed `is_trusted_service_context()`, prevents `ticket_number` spoofing, adds `BEFORE INSERT` issue field-injection protection, expands NULL-safe issue update guards across all protected columns, handles re-resolved `resolved_at`, fixes `prevent_audit_tampering()` `search_path` + `ON DELETE CASCADE`, and locks down `PUBLIC` function `EXECUTE` grants.

### Existing Production Recovery (Where Migration 01 Already Exists)
1. **Run `supabase/diagnostics/production_preflight.sql`** (read-only) to confirm all Migration 01 objects exist cleanly.
2. **Skip Migration 01** (`20261130000001_initial_schema.sql`).
3. Execute **Migrations 02 → 03 → 04 → 05 → 06 → `20261202000001`** sequentially, verifying after each step per `docs/PRODUCTION_RECOVERY_EXECUTION_PLAN.md`.
