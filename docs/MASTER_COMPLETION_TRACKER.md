# CampusFix Master Completion Tracker

Status: **NOT READY FOR RELEASE**

This tracker records verified evidence only. Passing application unit/build
checks does not establish migration, tenant-isolation or production safety.

## Repository baseline

- [x] Worktree and branch inventory completed.
- [x] Primary branch/remote values verified.
- [x] Migration and test inventory completed.
- [x] Resource limits and primary container identities inspected.
- [ ] Hosted schema and migration ledger inventory.
- [ ] Production backup and isolated restoration rehearsal.

## Local implementation verification

- [x] TypeScript validation passed after generated `.next` types were refreshed.
- [x] ESLint validation passed.
- [x] 71 unit tests passed.
- [x] Production build passed with 40 static pages.
- [x] Git whitespace validation passed.
- [x] Legacy, tenant-final, and populated Phase 3 integration suites executed:
  20 files / 53 tests passed; no skips.
- [x] Tenant HTTP, security-matrix, onboarding/enrolment, attachment and AI
  authorization suites passed on isolated local targets.
- [ ] Playwright suite executed for the final migration state.

## Security and tenancy

- [x] Anonymous profile visibility denied in both schema generations
  (legacy empty RLS result or final-schema `42501`).
- [x] Selected two-organisation real-session matrix passed.
- [x] Selected cross-tenant API/direct-database checks passed.
- [x] Storage inventory and local legacy attachment copy/rollback tests passed.
- [ ] Exhaustive route, RPC, storage, and SECURITY DEFINER authorization audit.
- [ ] Security-definer function search paths and grants verified on a
  production-shaped fixture.

## Database and deployment

- [x] Fresh final-schema migrations and Phase 3 populated backfill replay
  passed in disposable local projects.
- [ ] Optional invitation and partially initialized recovery variants replayed
  again against the current final migration set.
- [ ] Migration rollback and restore runbooks evidenced.
- [ ] Netlify compatibility and environment inventory verified.
- [ ] Email delivery verified with a real provider test.
- [ ] Explicit production owner approval obtained.

## Release gate

Production cutover is prohibited until all release-blocking items above have
real evidence. No hosted migration or destructive operation has been run.
