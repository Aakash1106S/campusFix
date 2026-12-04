# Production Migration Baseline

Date: 2026-12-04
Environment: Supabase Production

## Migration history

- Original migrations 01–08: recovered historical baseline.
- 20261202000003: historical recovery migration.
- 20261202000004: superseded legacy invitation migration,
  intentionally not applied.
- 20261203000001 through 20261203000021:
  applied and recorded in production.
- 20261204000001: applied and recorded in production.

## Verification

- 22 tenant migrations recorded.
- 31 application tables with RLS enabled.
- 29 enabled database triggers.
- 10 validated tenant foreign key constraints.
- Zero unowned tenant records.
- Zero invalid tenant relationships.
- Zero ineligible active memberships.
- Zero active organisations without eligible administrators.

## Backup

Final database backup:
production-final-20261204-223212.dump

Archive readability and SHA-256 verification passed.
Full restoration verification remains pending.
No registered storage objects at the latest inspection.

## Deployment restrictions

Do not run automated database push against production
until the historical migration baseline is reconciled.

Do not replay historical recovery migrations or apply
the superseded legacy administrator invitation migration.

Future migrations require isolated testing, validated
backups and explicit production approval.

## Outstanding work

- Historical migration baseline reconciliation.
- Final backup restoration test.
- Deferred browser regression testing.
- Independent security review.
