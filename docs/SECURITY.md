# CampusFix Security

CampusFix uses exactly two application roles:

- `STUDENT`
- `ADMIN`

Normal application access requires an authenticated, verified, active, non-deleted, and
non-banned profile.

Application mutations must use server-side authorization. RLS is an additional database
boundary and must not be weakened for frontend convenience.

## Secrets

- `NEXT_PUBLIC_SUPABASE_URL` and the publishable key may be browser configuration.
- `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` must remain server-only.
- Do not place credentials in source, migrations, tests, documentation, or Git history.
- Any previously exposed credential-like values must be rotated through provider dashboards.

## Storage

The hardened integration suite observes existing JWT behavior for inactive, banned, deleted,
and unverified users. Banning or deleting a user does not imply that this test suite proves
every already-issued refresh token is revoked; it verifies protected PostgREST reads against
the existing local session and database eligibility checks.

The private `issue-attachments` bucket stores objects only under:

```text
issues/{issue-id}/{filename}
```

Signed URLs must not expose objects to users who do not own or administer the issue.
