# Phase 3 local migration report

Status: incomplete; draft migration and local checks are not approval for hosted execution.

## Ownership decisions

| Objects | Decision |
| --- | --- |
| `auth.users`, `profiles` | Global identity; legacy fields remain. Membership is organisation-specific. |
| `organisations`, memberships, settings, applications, platform owners, tenant invitations | Existing control-plane/foundation model; no platform owners are granted. |
| `issues`, `assignments`, `issue_updates`, `issue_groups`, `issue_group_members`, `notifications`, `categories`, `campus_locations`, `ticket_counters` | Existing rows receive Kalvium ownership. New legacy writes may remain NULL; catalog inserts receive Kalvium only while it is the sole organisation. |
| `retained_issue_archives`, `profile_security_audit` | No tenant is inferred where historical provenance can no longer be verified. Manual inventory and an ownership design are outstanding. |
| `admin_invitations` | Optional legacy global invitation workflow remains untouched; tenant-scoped invitations are separate foundation records. |
| `api_rate_limits` | Global identity/action abuse counters; tenant quotas require a later separate design. |
| `storage.objects` | Private existing bucket and paths unchanged. Ownership is inferred via issue IDs for future inventory only. |

The draft migration locks writers, checks a sole deterministic Kalvium organisation and eligible existing membership state, snapshots counts, then inserts memberships without changing profile or Auth accounts. Inactive, banned or deleted accounts become SUSPENDED; unverified accounts become PENDING; verified active users become ACTIVE. It fails on orphaned/mismatched identities or conflicting memberships. It uses temporary column defaults removed in the same transaction to populate existing immutable audit/notification rows without firing update triggers.

Composite foreign keys protect *non-null* issue/category/reporter and child issue/group/recipient associations. Existing application writes still omit organisation IDs; nullable keys use PostgreSQL MATCH SIMPLE, so they do not offer full cross-tenant integrity. Existing global `categories.code`, location and yearly counter uniqueness remain in place to preserve old foreign keys and ticket generation; duplicate codes or locations across tenants and independent counters are not yet supported. Locations are free-text on issues and cannot be safely foreign-keyed. No global authorization or storage policy is replaced. Do not onboard another tenant.

Memberships are a point-in-time snapshot: later signup, account activation or profile edits are not synchronised with membership rows. They cannot be treated as authoritative until reconciliation and an approved tenant-aware lifecycle are implemented. Legacy category and location inserts receive Kalvium through a temporary trigger only while exactly one organisation exists; they fail closed if another organisation exists. Remove this trigger during tenant-aware cutover. Organisation columns have no persistent defaults.

## Local results and limitations

Two populated local Supabase baselines, with and without the draft legacy invitation migration, were used. Each began with five profiles, two issues, one assignment, two issue updates, one notification, one duplicate group and member, eight categories, 15 locations, one ticket counter, one archive and two profile security audit rows. In the checked snapshots these counts remained unchanged. The migration produced one active administrator, one active student, one pending student and two suspended students; fixture attachment paths were unchanged. An additional pre-existing organisation caused a transactional failure and left no issue tenant column or membership rows. A newly created second-organisation test fixture was subsequently removed from the disposable database.

The final migration was applied on both variants; phase3 SQL fixture and authenticated admin ownership-reassignment tests passed. Existing integration tests passed 14/14, tenant integration tests 20/20 and new fixture API tests 2/2 on the draft-present variant; the legacy SQL suite passed 18/18 on the draft-absent variant. SQL tests are transactional and the legacy SQL suite uses temporary grants; PostgREST tests validate browser-role denial. Unit tests passed 43/43 and Playwright passed 4/4. TypeScript, lint and production build passed. The suite does not establish full production or multi-tenant isolation. No hosted state was inspected. An actual recovery-schema clone and comprehensive authenticated browser journeys remain untested.

## Storage cutover and rollback

Future objects should be copied to `organisations/{organisation-id}/issues/{issue-id}/{filename}` only after ownership inventory. Compare object counts and cryptographic hashes, update database references only after copy verification, switch storage policies and application readers together, retain originals until rollback expires, and test reversal using the verified backup. No object is moved by this phase. Restore-tested backups and a maintenance window are prerequisites; after tenant data is live, prefer a forward correction or tested point-in-time restore over dropping tenant columns. Ownership assignment must not be applied to unknown/multiple-organisation data without manual reconciliation.
