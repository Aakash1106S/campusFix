# Combined Phase 3 and 4 — implementation status

Status: **incomplete; do not expose a second organisation or deploy this work**.

The Phase 3 draft and its preservation evidence are in `PHASE3_MIGRATION_REPORT.md`. Phase 3 still has nullable ownership, global category and location uniqueness and a global ticket counter. It does not provide tenant isolation. Production ownership, schema history, backups and storage state have not been verified.

## Changes prepared in this checkpoint

- `20261203000004_tenant_authorization_helpers.sql` adds membership and organisation-admin predicates. They check the authenticated subject, verified non-banned Auth user, active global profile, active membership and active organisation. These functions are not wired into existing policies or routes.
- `20261203000005_tenant_membership_selector.sql` exposes only the caller's memberships and organisation status to authenticated callers. It does not grant complaint access. Suspended/pending statuses are returned so a future UI can explain them; active access must still be checked separately.
- `20261203000006_platform_owner_helper.sql` checks the separate owner table without granting organisation complaint access. No automatic owner is created.
- `src/lib/auth/organisation-context.ts` validates an untrusted slug against the session's memberships and rechecks eligibility. It is a preparation utility, not yet used as the application's authorization boundary.
- Issue creation's service-role duplicate scan now requires an issue organisation ID and filters candidates to that organisation. It skips duplicate detection for unowned legacy writes. This alone does not secure global categories, triage endpoints, RLS, storage, or other service-role routes.
- `20261203000007_organisation_ticket_counters.sql` adds a separate tenant/year counter seeded from the highest legacy Kalvium counter or ticket value. A service-only reservation helper passed local concurrency and boundary checks; the existing issue trigger still uses the global counter. The helper has not been integrated into issue insertion or a tenant-authorized API.

The helper migrations applied on isolated draft-present and draft-absent local projects. Transactional SQL tests passed on both. Real local Auth/PostgREST helper tests on the draft-absent project exercise different roles across organisations, inactive membership, suspended organisations, banned identity, the selector and platform-owner separation. The draft-present regression suite passed 14/14, and the legacy transactional SQL suite passed 18/18. The new AI query unit tests use mocked clients and make no Gemini request. Unit tests passed 48/48; the existing public/route-guard Playwright suite passed 4/4. TypeScript and lint passed. The recovery-schema variant, tenant-level RLS, tenant storage, cross-tenant API isolation and authenticated end-to-end journeys were not validated in this checkpoint.

## Work still required before cutover

1. Resolve all nullable tenant ownership and membership lifecycle, quarantine unverifiable historical data, and enforce composite constraints without a permanent Kalvium default.
2. Replace global category/location constraints and issue references while preserving Kalvium data; implement independent, atomic tenant ticket counters.
3. Replace every global RLS policy and every `profiles.role`/`is_admin()` authorization path with membership-scoped checks in a coordinated schema and application release. Disable legacy global administrator provisioning.
4. Require a verified organisation selector on every page, API, RPC and service-role operation; add a secure selector UI and no-membership/pending/suspended states.
5. Implement and validate tenant-prefixed storage paths and independent storage RLS, with copy/hash/reference/rollback sequencing for old objects. Account for existing signed URL expiration.
6. Scope all AI categories, triage operations and duplicate grouping to the authorized organisation, and validate AI isolation with mocks.
7. Test both draft variants and a recovery-schema clone with populated data, real multi-organisation Auth sessions, Storage, concurrent ticket creation and authenticated Playwright journeys. Validate generated types and all regression suites.

No production migration is authorised by this local report. A hosted read-only schema and ownership inventory, migration ledger reconciliation, validated restore and maintenance/rollback plan are required before a separately approved deployment. Rolling back application code alone after a future RLS cutover is unsafe.
