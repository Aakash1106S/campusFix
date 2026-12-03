> Release gate: the multi-tenant migration, attachment tooling and security matrix are not yet fully validated. Do not deploy or activate public onboarding based on this document alone. `netlify.toml` records `npm run build` and `.next`; Netlify must detect its Next.js runtime for App Router and server routes. Review [Netlify’s Next.js setup](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) and verify the runtime in an isolated preview before any approved release.

# CampusFix Deployment Checklist

Production deployment remains blocked until isolated database testing and live migration review are complete.

The current multi-tenant code is a local draft. Tenant invitation messages use a
server-only `RESEND_API_KEY` and `CAMPUSFIX_EMAIL_FROM`; never expose these via
`NEXT_PUBLIC_*`. Set `NEXT_PUBLIC_APP_URL` to the canonical HTTPS origin. If
delivery is unavailable, the invitation remains pending and an authorised owner
or organisation administrator can resend it after delivery is configured.
The provider's [send-email API reference](https://resend.com/docs/api-reference/emails/send-email)
describes sender and API requirements. No provider configuration or real email
delivery has been verified. Restrict email-provider, application and proxy logs
so invitation message bodies and tokens are not captured.

## Required manual actions

1. Test the recovery migration against a disposable Supabase or PostgreSQL environment.
2. Review the real production baseline and backup/recovery procedure.
3. Configure Supabase auth redirect URLs and email templates.
4. Configure the private `issue-attachments` bucket and Storage policies.
5. Set server-only service-role and Gemini secrets in the deployment environment.
6. Set the public Supabase URL and publishable key.
7. Rotate any credential-looking values previously committed or exposed.
8. Run production build, unit, Playwright, and database verification checks.
9. Obtain explicit approval before any production SQL mutation.
10. Deploy only after migration verification and the external approval gate.

No live database migration or public deployment was performed by this repository inspection.

### Authentication redirect URLs

The app constructs confirmation and recovery callback URLs from the current application origin.
Set `NEXT_PUBLIC_APP_URL` to the canonical origin for each deployment context; administrator
invitation email redirects are generated server-side from this setting, not from an untrusted
request host. Use HTTPS in production. In Supabase Auth URL Configuration, allow the applicable
paths for each environment:

- Local development: `http://localhost:3000/auth/callback`
- Local administrator invitation landing page: `http://localhost:3000/admin/invitation`
- Netlify production/custom domain: `https://<your-app-domain>/auth/callback`
- Netlify production/custom domain administrator invitation landing page: `https://<your-app-domain>/admin/invitation`
- Netlify deploy previews, if used for auth testing: the corresponding preview origin callback
- Netlify deploy previews, if used for invitation testing: the corresponding preview origin `/admin/invitation`

Password recovery returns to `/reset-password` after the shared callback establishes the Supabase
session. Tenant invitation links carry a one-time token in the URL fragment; the
recipient signs in using the verified invited email, then accepts the invitation.
An existing identity is reused without changing its global role. The old global
administrator invitation workflow is retired in the tenant draft. Supabase Auth
email verification and password recovery still require separate SMTP and redirect
configuration. Do not expose service-role credentials to configure these URLs.

### Attachment migration preparation

`scripts/migrate-issue-attachments.mjs` is a draft, per-issue operator tool. It was tested only against disposable local storage. Do not run it on hosted storage until the migration, owner mapping, access controls, backup, restore, and rollback procedure have been independently reviewed and approved. It operates on one issue at a time. The read-only `supabase/diagnostics/attachment_inventory.sql` inventories bucket metadata and known live, issue-update, and retained archive references in a repeatable-read snapshot, and flags missing, ambiguous, mismatched, unverified and unreferenced-by-known-records objects for review. It was tested only on local fixtures; unexpected archive shapes fail closed. Protect its output as sensitive operational data. An unreferenced classification is not permission to delete, and metadata inventory does not establish that object bytes are intact. Keep the service key in a secure process environment and the private manifest in access-controlled storage; never print or commit either.

The operator supplies the project origin in `CAMPUSFIX_MIGRATION_SUPABASE_URL` and the server-side key in `CAMPUSFIX_MIGRATION_SERVICE_KEY`. Run `node scripts/migrate-issue-attachments.mjs inventory ISSUE_UUID MANIFEST_PATH` for each reviewed issue. Inventory reads the current issue and source objects, verifies tenant ownership and records hashes without changing remote state. Review each manifest and compare counts with the external inventory. For an approved change, `apply` requires `CAMPUSFIX_MIGRATION_CONFIRM_TARGET` to exactly match the intended project origin. It verifies the original bytes, copies into the tenant path without overwriting, verifies the copied bytes, and atomically updates references only if their previous values and tenant ownership still match. Repeating `apply` verifies the destination and accepts the completed state; an interruption before reference update can be retried with the same manifest. Unexpected state, unknown paths or hash mismatches require investigation.

For rollback, retain the manifest and original objects, set the same explicit target confirmation, and run `rollback` for the issue. The tool verifies original hashes and switches references back only if they still match the migrated state. Originals and copies are never deleted. Quiesce conflicting writes or handle compare-and-swap failures explicitly, account for previously issued signed URLs and their expiration, and rehearse backup restoration. A successful local run is not authorization or proof that hosted storage is safe to modify.

### Release sequence after the local gate is closed

The following is a review sequence, not authorization to operate on a hosted system:

1. Inventory the hosted migration history, schema, RLS, grants, triggers, Auth redirects, bucket policy, and existing Kalvium ownership **read-only**. The local-reviewed aggregate checks are `supabase/diagnostics/phase3_preflight.sql` and `supabase/diagnostics/tenant_cutover_postflight.sql`; protect their output and verify the connection target independently. A passing local structural check does not establish historical ownership or production safety. Reconcile any orphaned or ambiguous records before choosing an exact migration path. Compare the inspected baseline with a representative isolated restoration; do not blindly replay the fresh-install sequence.
2. Take a consistent database and object backup, rehearse restoration in isolation, and record the recovery point and expected interruption. Prepare and review the exact schema/backfill order, tenant ownership assertions, application version, attachment inventory, and rollback decision points. Migrations must not assign unexplained records by guesswork.
3. Configure Netlify build and runtime environment scopes for the public Supabase URL and publishable key, canonical app URL, and server-only Supabase service role, Gemini, email provider and sender settings. Configure Supabase Auth confirmation, invitation and recovery redirects and SMTP. Never put secrets in public variables, source files, browser bundles or logs. Validate configuration in an isolated preview.
4. Following explicit owner approval, perform the reviewed database changes while coordinating the application cutover. Verify backfill counts, complaint/ticket identity, membership roles, tenant foreign keys, RLS, function grants and storage policies before exposing the new application. Keep public onboarding disabled.
5. Establish the first platform owner through a separately reviewed, audited production bootstrap procedure; the local bootstrap script must not be reused. Independently verify Kalvium's administrator and existing memberships, then activate Kalvium only after ownership and admin eligibility checks succeed.
6. Reconcile a complete attachment inventory and follow the separately approved migration procedure above. Preserve original objects and account for issued signed URL expiry. Restore references or the validated backup if verification fails; coordinate database and application rollback so neither version runs against an incompatible schema.
7. In a controlled smoke test, exercise verified sign-in and recovery, organisation selection, complaint creation, notification, admin assignment and resolution, and private signed attachment access. Test negative cross-tenant and suspended-membership cases with disposable authorised accounts. Verify error rates, audit events, email delivery and data counts. Only after independent sign-off consider public onboarding.

Migration 19 leaves historical `PENDING` AI states unchanged to avoid rewriting or guessing the status of existing work. Before a future approved cutover, inventory those rows read-only, distinguish genuinely in-flight work from abandoned work, and review any recovery procedure on an isolated copy. New reports default to `UNAVAILABLE` until an eligible service-side AI result is committed; an unavailable service credential or interrupted new AI request therefore does not strand a new report in `PENDING`.
