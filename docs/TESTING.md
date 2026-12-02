# CampusFix Testing

## Local checks

```bash
npm run test
npx tsc --noEmit
npm run lint
npm run build
npx playwright test
```

## Database recovery testing

Do not test migrations against production. Use a disposable PostgreSQL or local Supabase
instance with Supabase-shaped `auth.users`, `storage.buckets`, `storage.objects`, and
authenticated/service roles.

Before applying the recovery migration:

1. Recreate only the disposable environment.
2. Apply migration 01 as the confirmed baseline.
3. Apply `20261202000003_campusfix_schema_recovery.sql`.
4. Run `supabase/diagnostics/verify_campusfix_recovery.sql`.
5. Exercise auth, RLS, lifecycle, storage, audit, notification, and rate-limit scenarios.

Static Vitest checks verify migration structure but are not substitutes for database integration tests.

## Local Supabase integration

```bash
npx supabase start
npx supabase db reset
npm run test:integration
npx supabase stop
```

The integration suite uses separate student, admin, anonymous, and service-role Supabase
clients against the local Auth, PostgreSQL, PostgREST, and Storage services.
