# CampusFix Local Supabase Integration Test Report

## Environment

- Complete local Supabase stack started through Docker.
- Local database recreated through `supabase db reset`.
- All migrations 01-09 applied successfully to the local stack.
- No hosted or production Supabase project was contacted.
- No live database migration or deployment was performed.

## Migration verification

The verification SQL reported zero rows for:

- Missing required catalog columns
- Missing required enum labels
- Unexpected public RLS policies
- Unexpected private Storage policies
- Missing required trigger names

## Integration tests

`npm run test:integration` passed 10/10 tests.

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

## Limitations

- This evidence applies to the disposable local stack, not production.
- Complete browser journeys and external email delivery were not executed.
- Hosted provider configuration and live credentials were not inspected or used.
