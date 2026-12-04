# Production Migration Baseline

Last verified: 2026-12-04
Environment: Supabase Production

## Migration history

The repository contains 34 migration files.

- Original migrations 01-08: historical recovered baseline.
  Their exact individual execution history is not established.
- 20261202000003: historical schema recovery migration.
- 20261202000004: superseded legacy administrator invitation
  migration, intentionally not applied to production.
- 20261203000001 through 20261203000021:
  applied and recorded in production.
- 20261204000001: applied and recorded in production.
- 20261204000002: database permission hardening,
  applied and recorded in production.
- 20261204000003: permission reconciliation,
  applied and recorded in production.

Production migration ledger: 24 entries.
Canonical isolated migration ledger: 33 entries,
excluding the superseded invitation migration.

Historical migration records must not be fabricated.

## Production verification

- 31 application tables with RLS enabled.
- 29 enabled database triggers at tenant cutover verification.
- 10 validated tenant foreign key constraints at cutover.
- Zero unowned tenant records at cutover.
- Zero invalid tenant relationships at cutover.
- Zero ineligible active memberships at cutover.
- Zero active organisations without eligible administrators
  at cutover.
- Production permission hardening committed successfully.
- Zero effective public-schema object permission differences
  between live production and the canonical database for
  anon, authenticated and service_role.
- Authenticated direct profile updates restricted to
  full_name and phone_number.
- All 15 manual production smoke tests passed.

## Backup and restoration

The backup production-final-20261204-223212.dump
was successfully restored into a network-isolated
Supabase PostgreSQL 17.12 container.

The initial restore inherited excessive default privileges.
After correcting conflicting target default privileges,
the isolated restoration passed the inspected assertions.

A newer pre-hardening backup was created:

pre-permission-hardening-20261204-232812.dump

Its archive inventory and SHA-256 verification passed.
This newer backup has not undergone a full restoration test.

Database archives do not independently guarantee recovery
of attachment object bytes or external service configuration.

## Schema reconciliation

The canonical and restored production public schemas
were compared after permission hardening.

Remaining observed differences:

- Timestamp defaults on categories and campus_locations:
  clock_timestamp() versus now().
- Table comments.
- Function grant statement ordering.

Effective table, column, function and sequence permissions
matched within the audited public-schema scope.

Managed auth and storage schemas were not established
as fully equivalent.

## Deployment restrictions

Do not run supabase db push against production.

Do not replay historical migrations or apply the
superseded legacy administrator invitation migration.

Future migrations require isolated testing, validated
backups, explicit production approval and post-deployment
verification.

New application functions must explicitly restrict PUBLIC
execution and grant only the required role permissions.

## Outstanding work

- Historical recovery replay and exact baseline provenance.
- Full browser regression on adequately resourced infrastructure.
- Independent security audit.
- Hosted disaster recovery in a separate environment.
- Full application and attachment restoration verification.
