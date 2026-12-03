# SaaS implementation plan

1. Foundation: isolated schema and deny-by-default tables; no onboarding or authorization switch.
2. Inspect hosted schema and validate backups under separate approval; reconcile migration history.
3. Design and test tenant keys, membership backfill, cross-tenant constraints and policies against representative data.
4. Coordinate tenant-aware application, service-role queries, RLS, storage and AI isolation.
5. Build reviewed organisation approval and invitation flows; enable further organisations only after adversarial isolation tests.

Phase 2 local tests cover the two supported draft variants. Before any production migration, reconcile the hosted schema and migration ledger without blindly replaying recovery and verify a restorable backup. Phase 3 begins only with separate approval.

The combined Phase 3/4 implementation is incomplete; see `COMBINED_PHASE3_PHASE4_REPORT.md` for the coordinated cutover and validation work.

Phase 3 is in progress: a local-only backfill draft has been exercised against populated fixtures. Complete tenant integrity, operational compatibility and validation before advancing. Phase 4 must implement membership-scoped authorization, tenant-aware application context, service-role filters and storage policies before additional organisations are exposed.
