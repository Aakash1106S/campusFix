# CampusFix Deployment Checklist

Production deployment remains blocked until isolated database testing and live migration review are complete.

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
