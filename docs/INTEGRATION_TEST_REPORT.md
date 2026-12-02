# CampusFix Local Supabase Integration Test Report

## Environment

- Complete local Supabase stack started through Docker.
- Disposable local database recreated through `npx supabase db reset --local`.
- All migrations 01-09 applied successfully to the local stack.
- No hosted or production Supabase project was contacted.
- No live database migration or deployment was performed.
- The reset completed successfully with a non-fatal warning that no `supabase/seed.sql` file matched the configured seed path.
- The local Supabase stack was stopped after verification; no `supabase_` containers remained.

## Migration verification

The verification SQL reported zero rows for:

- Missing required catalog columns
- Missing required enum labels
- Unexpected public RLS policies
- Unexpected private Storage policies
- Missing required trigger names

All 13 listed application tables had RLS enabled. The `issue-attachments` bucket was private
and had the expected three Storage policies.

## Integration tests

Latest local run: `npm run test:integration` passed **11/11 tests**.

The verification pipeline also reported:

- `npm run test`: **22/22 tests passed**.
- `npm run lint`: passed with no ESLint warnings or errors.
- `npx tsc --noEmit`: passed.
- `npm run build`: passed.
- Missing-environment preflight: exited nonzero when `API_URL`, `ANON_KEY`, and `SERVICE_ROLE_KEY` were absent.

The corrected assertions verified:

- Cross-user issue updates and deletes leave the original issue and title intact when checked through the admin session.
- Owner downloads use Supabase Storage `download()` and match uploaded PNG bytes.
- Cross-user Storage downloads are denied.
- After an owner delete attempt, the test downloads the object again and checks that its bytes
  remain unchanged; it does not infer denial solely from the delete response.
- Cleanup verifies Storage object absence by listing its containing folder, verifies issue
  absence through the admin client, and verifies Auth user removal (accepting the Auth
  `user_not_found` response for an already-deleted test user).
- Inactive existing and new sessions return no protected data; Supabase local sign-in can still succeed for an inactive profile.
- Banned existing sessions return no protected data and new sign-in is denied.
- Deleted existing sessions receive a successful protected-profile query with no rows after
  deletion; new sign-in is denied.

Covered behaviors:

- Verified student profile creation with `STUDENT` role
- Anonymous protected-read isolation
- Student issue ownership
- Ticket-number authority and spoof prevention
- Student immutable-field and role escalation denial
- Admin lifecycle and immutable-field enforcement
- Audit, assignment, and notification forgery denial
- Internal-note confidentiality
- Storage ownership and REPORTED-state restrictions
- Atomic fixed-window rate limiting
- Unverified, inactive, banned, and deleted account handling
- Cross-user issue isolation
- Internal-note confidentiality
- Real Storage upload/download/delete behavior
- Unit test and integration test separation
- Missing-environment preflight behavior

## Limitations

- This evidence applies to the disposable local stack, not production.
- Complete browser journeys and external email delivery were not executed.
- Hosted provider configuration and live credentials were not inspected or used.
- The legacy superuser SQL security script was attempted but is not RLS-compatible because it
  does not establish real `auth.uid()` and verified-profile sessions. It fails before meaningful
  RLS assertions; the real Supabase client suite is the evidence source for RLS behavior.
