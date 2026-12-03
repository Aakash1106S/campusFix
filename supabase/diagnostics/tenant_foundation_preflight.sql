-- Read-only catalog inventory and aggregate row counts for a separately approved operator.
BEGIN READ ONLY;
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
SELECT n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity, c.relacl
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname;
SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default
FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position;
SELECT n.nspname, t.typname, e.enumlabel, e.enumsortorder FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace JOIN pg_enum e ON e.enumtypid = t.oid
WHERE n.nspname = 'public' ORDER BY t.typname, e.enumsortorder;
SELECT rolname, rolbypassrls, rolsuper FROM pg_roles
WHERE rolname IN ('anon','authenticated','service_role','postgres');
SELECT c.relname, con.conname, pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public'
ORDER BY c.relname, con.conname;
SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname;
SELECT table_name, grantee, privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND grantee IN ('PUBLIC','anon','authenticated','service_role')
ORDER BY table_name, grantee, privilege_type;
SELECT name, to_regclass('public.' || name) AS existing_object
FROM unnest(ARRAY['profiles','organisations','organisation_memberships','platform_owners',
  'organisation_settings','organisation_applications','organisation_admin_invitations']) AS name;
SELECT c.relname, (xpath('/row/count/text()', query_to_xml(format('SELECT count(*) AS count FROM %I.%I', n.nspname, c.relname), false, true, '')))[1]::text AS exact_count
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND c.relname IN ('profiles','issues','assignments','issue_updates','issue_groups','issue_group_members','notifications','categories','campus_locations','admin_invitations','retained_issue_archives','profile_security_audit')
ORDER BY c.relname;
SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname IN ('public','storage') ORDER BY schemaname, tablename, policyname;
SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS arguments,
       p.prosecdef, p.proconfig, p.proacl
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' ORDER BY p.proname;
SELECT event_object_schema, event_object_table, trigger_name, action_statement
FROM information_schema.triggers WHERE event_object_schema IN ('public','auth') ORDER BY 1,2,3;
SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'issue-attachments';
COMMIT;
