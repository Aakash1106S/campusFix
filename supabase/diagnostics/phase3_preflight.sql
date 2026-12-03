-- Read-only inventory only; operator must independently verify and authorise the target.
BEGIN READ ONLY;
SELECT id,slug,status FROM public.organisations ORDER BY slug;
SELECT role,is_active,count(*) FROM public.profiles GROUP BY role,is_active ORDER BY role,is_active;
SELECT count(*) AS orphaned_or_email_mismatched_profiles
FROM public.profiles p LEFT JOIN auth.users u ON u.id=p.id
WHERE u.id IS NULL OR lower(p.email) IS DISTINCT FROM lower(u.email);
SELECT count(*) AS ineligible_profiles FROM public.profiles p JOIN auth.users u ON u.id=p.id
WHERE NOT p.is_active OR u.email_confirmed_at IS NULL OR u.deleted_at IS NOT NULL OR u.banned_until > now();
-- This preflight is for the reviewed legacy baseline after recovery/catalog
-- preparation and before migration 03. A missing required table is an error.
SELECT count(*) AS issues_without_reporter_profile FROM public.issues i LEFT JOIN public.profiles p ON p.id=i.reporter_id WHERE p.id IS NULL;
SELECT count(*) FILTER (WHERE c.id IS NULL) AS issues_with_unknown_category,
 count(*) FILTER (WHERE i.ai_suggested_category IS NOT NULL AND ai.id IS NULL) AS issues_with_unknown_ai_category
FROM public.issues i LEFT JOIN public.categories c ON c.code=i.category::text
LEFT JOIN public.categories ai ON ai.code=i.ai_suggested_category::text;
SELECT count(*) FILTER (WHERE p.role='ADMIN' AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=now())) AS eligible_legacy_admins,
 count(*) FILTER (WHERE p.role='ADMIN' AND (p.is_active IS NOT TRUE OR u.id IS NULL OR u.email_confirmed_at IS NULL OR u.deleted_at IS NOT NULL OR u.banned_until>now())) AS ineligible_or_unverified_legacy_admins
FROM public.profiles p LEFT JOIN auth.users u ON u.id=p.id;
SELECT count(*) AS history_rows_requiring_independent_ownership_review FROM public.retained_issue_archives;
SELECT c.relname, (xpath('/row/count/text()',query_to_xml(format('SELECT count(*) AS count FROM %I.%I',n.nspname,c.relname),false,true,'')))[1]::text AS exact_count
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='r' AND c.relname IN
('profiles','issues','assignments','issue_updates','issue_groups','issue_group_members','notifications','categories','campus_locations','ticket_counters','retained_issue_archives','profile_security_audit','admin_invitations','api_rate_limits')
ORDER BY c.relname;
SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns
WHERE table_schema='public' AND column_name='organisation_id' ORDER BY table_name;
COMMIT;
