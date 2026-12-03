> Migration-20 local continuation: tenant administrators can manage a display contact and opt out of in-app issue-status or assignment notifications. The owner-reviewed official email remains unchanged, active members can read their selected tenant contact, and submission/security notifications remain unconditional. Three fresh local migration variants and the current browser groups passed; hosted state and the remaining release requirements are not verified. See [the checkpoint](COMBINED_PHASE3_PHASE4_CHECKPOINT.md).

> Local continuation (2026-12-03): Migrations 03–16 replayed with legacy preservation checks on fresh disposable databases with and without the optional invitation migration; recovery was tested only against a complete baseline. Eight authenticated/local browser journeys, 59 unit tests, lint, type checking and the production build passed. The comprehensive security matrix, realistic partial recovery, production-safe storage migration and operational readiness remain incomplete. See [the execution checkpoint](COMBINED_PHASE3_PHASE4_CHECKPOINT.md) for current details.

# SaaS implementation progress

**Current status: incomplete; do not deploy or expose a second organisation.**
The latest local continuation connects tenant-aware complaint creation and
management, scoped membership suspension and approval requests, organisation
switching, basic settings, private tenant-prefixed attachments, and AI opt-in.
Platform owner and organisation onboarding, tenant administrator invitations,
the full security and migration matrix, and production prerequisites remain
unfinished. See `COMBINED_PHASE3_PHASE4_CHECKPOINT.md` for exact details and
test results. The entries below are historical and do not describe the latest
state.

Phase 2 adds a migration and domain types for the foundation, a read-only preflight and design documentation. Existing application authorization and data are untouched. Kalvium is a pending seed without members; onboarding, membership authorization, invitation processing, owner provisioning, timestamps maintained on updates, and data backfill remain future work. Check the implementation report for actual test results and production prerequisites.

Isolated Supabase baseline 01–08 plus draft 10 and tenant foundation applied successfully without migration 09. Tenant SQL transaction and 18 real-client permission cases passed. Existing integration tests had 11 passes and 3 failures; legacy SQL stopped at test 6. Full tenant negative and workflow coverage, draft-absent compatibility and resolution of baseline differences remain required. No production verification has been performed.

Closure work identified an administrator identity-field gap in migration 08 and added migration `20261203000002_issue_identity_guard.sql`. Invitation fixtures now create invitations before Auth accounts. Legacy SQL fixtures use verified identities and current lifecycle and retention rules. On isolated Supabase projects, the sequence 01–08, optional invitation draft 10, foundation 11 and guard 12 passed tenant SQL tests both with and without draft 10. With the draft, integration tests passed 34/34 and legacy SQL passed 18/18. Tenant API tests passed 20/20 without the draft. Unit tests passed 43/43; see the final implementation report for remaining verification. No hosted verification was performed.

Final local checks: TypeScript, lint, production build, tracked and untracked whitespace checks passed; Playwright passed 4/4. The legacy SQL suite is transactional and grants extra permissions for its RLS simulations, so real PostgREST permission tests remain the evidence for actual browser-role grants. The production schema, live settings, backup restoration and complete authenticated browser journeys have not been verified. Tenant onboarding, invitation acceptance/revocation, tenant-scoped authorization, data backfill and storage migration remain future work.

Phase 3 draft tested against populated disposable local baselines with and without the legacy invitation draft. Local membership backfill and selected cross-organisation checks passed; important limitations and remaining tests are recorded in `PHASE3_MIGRATION_REPORT.md`. This is not a completed tenant isolation cutover.

Combined Phase 3/4 checkpoint: membership, administrator, owner and membership-selector helpers plus an unused server resolver are prepared, and service-role duplicate candidate queries have an organisation predicate. Existing authorization and storage remain global; the multi-tenant core is incomplete. See `COMBINED_PHASE3_PHASE4_REPORT.md`.

Latest continuation: tenant ticket counter preparation is locally applied and an initial concurrent reservation test passed. It is not connected to issue creation. The exact next action and remaining workstreams are in `COMBINED_PHASE3_PHASE4_CHECKPOINT.md`.
