-- CampusFix recovery verification (read-only)

\echo '=== Required tables and columns ==='
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    table_name IN (
      'profiles','issues','issue_updates','categories','campus_locations',
      'retained_issue_archives','profile_security_audit','api_rate_limits'
    )
  )
ORDER BY table_name, ordinal_position;

\echo '=== Missing required catalog columns (should return zero rows) ==='
WITH required(table_name, column_name) AS (
  VALUES
    ('categories','id'),('categories','code'),('categories','name'),
    ('categories','description'),('categories','default_department'),
    ('categories','is_active'),('categories','sort_order'),
    ('categories','created_by'),('categories','created_at'),
    ('categories','updated_at'),
    ('campus_locations','id'),('campus_locations','zone'),
    ('campus_locations','building'),('campus_locations','floor'),
    ('campus_locations','room_or_area'),('campus_locations','is_active'),
    ('campus_locations','created_by'),('campus_locations','created_at'),
    ('campus_locations','updated_at')
)
SELECT r.*
FROM required r
WHERE NOT EXISTS (
  SELECT 1
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = r.table_name
    AND c.column_name = r.column_name
);

\echo '=== Enum labels ==='
SELECT t.typname, e.enumlabel
FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public'
ORDER BY t.typname, e.enumsortorder;

\echo '=== Missing required enum labels (should return zero rows) ==='
WITH required(type_name, label) AS (
  VALUES
    ('user_role','STUDENT'),('user_role','ADMIN'),
    ('issue_category','ELECTRICAL'),('issue_category','PLUMBING'),
    ('issue_category','NETWORK'),('issue_category','CLASSROOM_EQUIPMENT'),
    ('issue_category','FURNITURE'),('issue_category','SANITATION'),
    ('issue_category','WATER_SUPPLY'),('issue_category','OTHER'),
    ('issue_priority','LOW'),('issue_priority','MEDIUM'),
    ('issue_priority','HIGH'),('issue_priority','URGENT'),
    ('issue_status','REPORTED'),('issue_status','ACKNOWLEDGED'),
    ('issue_status','ASSIGNED'),('issue_status','IN_PROGRESS'),
    ('issue_status','RESOLVED'),('issue_status','REJECTED'),
    ('issue_status','REOPENED'),('issue_status','UNDER_REVIEW'),
    ('issue_status','APPROVED'),('notification_type','STATUS_UPDATE'),
    ('notification_type','NEW_ASSIGNMENT'),('notification_type','ISSUE_RESOLVED'),
    ('notification_type','REOPENED'),('notification_type','SYSTEM'),
    ('update_type','STATUS_CHANGE'),('update_type','ASSIGNMENT'),
    ('update_type','NOTE'),('update_type','REOPEN'),('update_type','RESOLUTION'),
    ('group_status','PROPOSED'),('group_status','CONFIRMED'),
    ('group_status','DISMISSED')
)
SELECT r.*
FROM required r
WHERE NOT EXISTS (
  SELECT 1
  FROM pg_enum e
  JOIN pg_type t ON t.oid = e.enumtypid
  JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public'
    AND t.typname = r.type_name
    AND e.enumlabel = r.label
);

\echo '=== Category seed ==='
SELECT code, name, default_department, is_active, sort_order
FROM public.categories
ORDER BY sort_order;

\echo '=== Location catalog (must start empty unless explicitly seeded) ==='
SELECT count(*) AS campus_location_count
FROM public.campus_locations;

\echo '=== Foreign keys and constraints ==='
SELECT conname, ns.nspname AS table_schema,
       c.relname AS table_name, pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace ns ON ns.oid = c.relnamespace
WHERE ns.nspname = 'public'
  AND c.relname IN (
    'issues','issue_updates','assignments','issue_groups',
    'issue_group_members','notifications','categories','campus_locations'
  )
ORDER BY c.relname, conname;

\echo '=== RLS enabled ==='
SELECT c.relname AS table_name, c.relrowsecurity
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname IN (
    'ticket_counters','profiles','issues','assignments','issue_updates','issue_groups',
    'issue_group_members','notifications','categories','campus_locations',
    'retained_issue_archives','profile_security_audit','api_rate_limits'
  )
ORDER BY c.relname;

\echo '=== Public RLS policies ==='
SELECT schemaname, tablename, policyname, permissive, roles, cmd
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

\echo '=== Unexpected public policies (should return zero rows) ==='
WITH expected(tablename, policyname) AS (
  VALUES
    ('profiles','profiles_select_policy'),
    ('profiles','profiles_update_policy'),
    ('profiles','profiles_insert_policy'),
    ('issues','issues_select_policy'),
    ('issues','issues_insert_policy'),
    ('issues','issues_update_policy'),
    ('issues','issues_delete_policy'),
    ('assignments','assignments_select_policy'),
    ('assignments','assignments_admin_manage_policy'),
    ('issue_updates','updates_select_policy'),
    ('issue_updates','updates_insert_policy'),
    ('issue_groups','groups_admin_policy'),
    ('issue_group_members','group_members_admin_policy'),
    ('notifications','notifications_select_policy'),
    ('notifications','notifications_update_policy'),
    ('notifications','notifications_delete_policy'),
    ('notifications','notifications_insert_policy'),
    ('categories','categories_select_policy'),
    ('categories','categories_admin_manage_policy'),
    ('campus_locations','locations_select_policy'),
    ('campus_locations','locations_admin_manage_policy')
)
SELECT p.*
FROM pg_policies p
LEFT JOIN expected e
  ON e.tablename = p.tablename AND e.policyname = p.policyname
WHERE p.schemaname = 'public'
  AND e.policyname IS NULL;

\echo '=== Storage bucket ==='
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'issue-attachments';

\echo '=== Storage policies ==='
SELECT policyname, permissive, roles, cmd
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND (
    policyname LIKE 'issue_attachment%'
    OR COALESCE(qual, '') LIKE '%issue-attachments%'
    OR COALESCE(with_check, '') LIKE '%issue-attachments%'
  )
ORDER BY policyname;

\echo '=== Unexpected private Storage policies (should return zero rows) ==='
SELECT policyname, permissive, roles, cmd
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND (
    COALESCE(qual, '') LIKE '%issue-attachments%'
    OR COALESCE(with_check, '') LIKE '%issue-attachments%'
  )
  AND policyname NOT IN (
    'issue_attachments_insert',
    'issue_attachments_select',
    'issue_attachments_delete'
  );

\echo '=== Functions and owners ==='
SELECT n.nspname AS schema_name,
       p.proname AS function_name,
       pg_get_userbyid(p.proowner) AS owner,
       p.prosecdef AS security_definer,
       pg_get_function_identity_arguments(p.oid) AS arguments,
       p.proconfig AS search_path
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'is_trusted_service_context','is_current_user_active_verified','is_admin',
    'generate_ticket_number','handle_new_user','protect_profile_insert_security',
    'protect_profile_security','is_valid_issue_transition','assert_issue_attachment_paths',
    'protect_issue_insert_integrity','protect_issue_integrity','log_issue_lifecycle_update',
    'prevent_audit_tampering','add_issue_note','protect_notification_integrity',
    'archive_issue_before_delete','log_profile_security_change',
    'consume_api_rate_limit','cleanup_campusfix_retention'
  )
ORDER BY p.proname, arguments;

\echo '=== Trigger inventory ==='
SELECT event_object_table, trigger_name, action_timing, event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table, trigger_name, action_timing;

\echo '=== Required trigger names (one row per expected trigger) ==='
SELECT trigger_name
FROM (
  VALUES
    ('on_auth_user_created'),
    ('tr_generate_ticket_number'),
    ('tr_protect_profile_insert_security'),
    ('tr_protect_profile_security'),
    ('tr_protect_issue_insert_integrity'),
    ('tr_protect_issue_integrity'),
    ('tr_log_issue_lifecycle'),
    ('tr_prevent_audit_tampering'),
    ('tr_protect_notification_integrity'),
    ('tr_archive_issue_before_delete'),
    ('tr_log_profile_security_change')
) expected(trigger_name)
WHERE NOT EXISTS (
  SELECT 1 FROM pg_trigger
  WHERE tgname = expected.trigger_name AND NOT tgisinternal
);

\echo '=== Trigger/function dependencies: audit trigger and lifecycle chain ==='
SELECT tgname, pg_get_triggerdef(oid)
FROM pg_trigger
WHERE NOT tgisinternal
  AND tgname IN (
    'on_auth_user_created','tr_generate_ticket_number','tr_protect_issue_insert_integrity',
    'tr_protect_issue_integrity','tr_log_issue_lifecycle',
    'tr_prevent_audit_tampering','tr_protect_notification_integrity'
  )
ORDER BY tgname;

\echo '=== API rate-limit and cleanup RPC ==='
SELECT subject_id, action, window_started_at, request_count
FROM public.api_rate_limits
LIMIT 20;

SELECT routine_name, security_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN ('consume_api_rate_limit','cleanup_campusfix_retention');

\echo '=== Archive and audit tables ==='
SELECT to_regclass('public.retained_issue_archives') AS retained_issue_archives,
       to_regclass('public.profile_security_audit') AS profile_security_audit,
       to_regclass('public.api_rate_limits') AS api_rate_limits;

\echo '=== Author nullability and actor context ==='
SELECT column_name, is_nullable, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'issue_updates'
  AND column_name IN ('author_id','is_internal','actor_context')
ORDER BY column_name;
