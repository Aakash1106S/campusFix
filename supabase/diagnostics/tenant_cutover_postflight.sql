-- Read-only evidence for the coordinated tenant cutover through migration 20.
-- Independently verify and authorise the connection target before running.
-- Zero anomaly counts are necessary, not sufficient, for tenant isolation.
-- This cannot prove that historical records were assigned to the correct owner.
BEGIN TRANSACTION READ ONLY;

-- Mandatory operational ownership. Historical archives and security audit
-- records are inventoried separately: ownership must never be guessed.
WITH ownership(table_name,total,unowned) AS (
 SELECT 'issues',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.issues
 UNION ALL SELECT 'categories',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.categories
 UNION ALL SELECT 'campus_locations',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.campus_locations
 UNION ALL SELECT 'assignments',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.assignments
 UNION ALL SELECT 'issue_updates',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.issue_updates
 UNION ALL SELECT 'notifications',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.notifications
 UNION ALL SELECT 'issue_groups',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.issue_groups
 UNION ALL SELECT 'issue_group_members',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.issue_group_members
 UNION ALL SELECT 'ticket_counters',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.ticket_counters
 UNION ALL SELECT 'organisation_ticket_counters',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.organisation_ticket_counters
) SELECT * FROM ownership ORDER BY table_name;

-- Check data relationships in addition to checking that FK constraints exist.
WITH inconsistent(relationship,rows) AS (
 SELECT 'issue reporter membership',count(*) FROM public.issues i LEFT JOIN public.organisation_memberships m ON (m.organisation_id,m.user_id)=(i.organisation_id,i.reporter_id) WHERE m.user_id IS NULL
 UNION ALL SELECT 'issue category',count(*) FROM public.issues i LEFT JOIN public.categories c ON (c.organisation_id,c.code)=(i.organisation_id,i.category) WHERE c.id IS NULL
 UNION ALL SELECT 'issue AI category',count(*) FROM public.issues i LEFT JOIN public.categories c ON (c.organisation_id,c.code)=(i.organisation_id,i.ai_suggested_category) WHERE i.ai_suggested_category IS NOT NULL AND c.id IS NULL
 UNION ALL SELECT 'assignment issue',count(*) FROM public.assignments a LEFT JOIN public.issues i ON (i.organisation_id,i.id)=(a.organisation_id,a.issue_id) WHERE i.id IS NULL
 UNION ALL SELECT 'update issue',count(*) FROM public.issue_updates u LEFT JOIN public.issues i ON (i.organisation_id,i.id)=(u.organisation_id,u.issue_id) WHERE i.id IS NULL
 UNION ALL SELECT 'group primary issue',count(*) FROM public.issue_groups g LEFT JOIN public.issues i ON (i.organisation_id,i.id)=(g.organisation_id,g.primary_issue_id) WHERE i.id IS NULL
 UNION ALL SELECT 'group member issue',count(*) FROM public.issue_group_members gm LEFT JOIN public.issues i ON (i.organisation_id,i.id)=(gm.organisation_id,gm.issue_id) WHERE i.id IS NULL
 UNION ALL SELECT 'group member group',count(*) FROM public.issue_group_members gm LEFT JOIN public.issue_groups g ON (g.organisation_id,g.id)=(gm.organisation_id,gm.group_id) WHERE g.id IS NULL
 UNION ALL SELECT 'notification issue',count(*) FROM public.notifications n LEFT JOIN public.issues i ON (i.organisation_id,i.id)=(n.organisation_id,n.issue_id) WHERE n.issue_id IS NOT NULL AND i.id IS NULL
 UNION ALL SELECT 'notification recipient membership',count(*) FROM public.notifications n LEFT JOIN public.organisation_memberships m ON (m.organisation_id,m.user_id)=(n.organisation_id,n.user_id) WHERE m.user_id IS NULL
) SELECT * FROM inconsistent ORDER BY relationship;

-- Review inactive, banned or unverified identities with ACTIVE memberships;
-- membership role is tenant-scoped and must not be inferred from profiles.role.
SELECT m.role,m.status,count(*) AS memberships,
 count(*) FILTER (WHERE p.id IS NULL OR p.is_active IS NOT TRUE OR u.id IS NULL OR u.email_confirmed_at IS NULL OR u.deleted_at IS NOT NULL OR u.banned_until > now()) AS ineligible_identity_count
FROM public.organisation_memberships m LEFT JOIN public.profiles p ON p.id=m.user_id
LEFT JOIN auth.users u ON u.id=m.user_id GROUP BY m.role,m.status ORDER BY m.role,m.status;
SELECT count(*) AS active_organisations_without_eligible_admin
FROM public.organisations o WHERE o.status='ACTIVE' AND NOT EXISTS (
 SELECT 1 FROM public.organisation_memberships m JOIN public.profiles p ON p.id=m.user_id JOIN auth.users u ON u.id=m.user_id
 WHERE m.organisation_id=o.id AND m.role='ORG_ADMIN' AND m.status='ACTIVE' AND p.is_active
 AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=now())
);
SELECT 'retained_issue_archives' AS table_name,count(*) AS records_requiring_separate_history_review FROM public.retained_issue_archives
UNION ALL SELECT 'profile_security_audit',count(*) FROM public.profile_security_audit;

-- A missing or unvalidated constraint, disabled trigger, or absent restrictive
-- policy needs review even when current data happens to have no bad rows.
WITH expected(table_name,constraint_name) AS (VALUES
 ('issues','issues_organisation_reporter_fkey'),('issues','issues_organisation_category_fkey'),('issues','issues_organisation_ai_category_fkey'),
 ('assignments','assignments_organisation_issue_fkey'),('issue_updates','updates_organisation_issue_fkey'),
 ('issue_groups','groups_organisation_primary_issue_fkey'),('issue_group_members','group_members_organisation_issue_fkey'),
 ('issue_group_members','group_members_organisation_group_fkey'),('notifications','notifications_organisation_issue_fkey'),
 ('notifications','notifications_organisation_recipient_fkey')
) SELECT e.table_name,e.constraint_name,c.oid IS NOT NULL AS present,c.convalidated,pg_get_constraintdef(c.oid) AS definition
FROM expected e LEFT JOIN pg_constraint c ON c.conrelid=to_regclass('public.'||e.table_name) AND c.conname=e.constraint_name AND c.contype='f' ORDER BY 1,2;
SELECT c.relname AS table_name,c.relrowsecurity,c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname;
SELECT n.nspname AS schema_name,c.relname AS table_name,t.tgname,t.tgenabled
FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE NOT t.tgisinternal AND n.nspname IN ('public','auth') ORDER BY 1,2,3;
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname IN ('public','storage') ORDER BY 1,2,3;
SELECT schemaname,tablename,policyname FROM pg_policies
WHERE schemaname='public' AND tablename IN ('issues','assignments','issue_updates','issue_groups','issue_group_members','notifications','categories','campus_locations')
 AND (coalesce(qual,'') ILIKE '%is_admin(%' OR coalesce(with_check,'') ILIKE '%is_admin(%') ORDER BY 1,2,3;

-- Include effective execution grants (including PUBLIC inheritance), owner,
-- definer status and search_path; review results against the migration files.
SELECT p.oid::regprocedure AS function_signature,pg_get_userbyid(p.proowner) AS owner,p.prosecdef,p.proconfig,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_role_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('authorize_tenant_ai_request','read_tenant_ai_candidates','write_tenant_ai_result',
 'write_tenant_ai_duplicate','bootstrap_platform_owner','replace_issue_attachment_references','emit_optional_issue_notification',
 'get_organisation_contact','get_organisation_admin_settings_v3','update_organisation_admin_settings_v3') ORDER BY 1;
SELECT has_column_privilege('authenticated','public.profiles','student_id_number','SELECT') AS authenticated_legacy_student_id_select,
 has_column_privilege('authenticated','public.profiles','department','SELECT') AS authenticated_legacy_department_select;
SELECT id,public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id='issue-attachments';
SELECT version,name FROM supabase_migrations.schema_migrations ORDER BY version;
COMMIT;
