-- CampusFix post-migration verification (read-only; migrations 01-09)
--
-- Run only through psql. The \set below is a psql meta-command; this file is not
-- directly executable in the Supabase SQL Editor.
--
-- The script inspects catalogs and Storage bucket configuration only. It does not
-- read application rows, invoke application functions (including retention cleanup),
-- or create/change schema, policies, grants, or data. The DO block only accumulates
-- assertion results and emits notices/errors.

\set ON_ERROR_STOP on

\echo '=== INFO: actual application table and RLS inventory ==='
WITH required(table_name) AS (
  VALUES
    ('ticket_counters'),('profiles'),('issues'),('assignments'),('issue_updates'),
    ('issue_groups'),('issue_group_members'),('notifications'),('categories'),
    ('campus_locations'),('retained_issue_archives'),('profile_security_audit'),
    ('api_rate_limits')
)
SELECT r.table_name,
       c.oid IS NOT NULL AS exists,
       COALESCE(c.relrowsecurity, FALSE) AS rls_enabled,
       COALESCE(c.relforcerowsecurity, FALSE) AS force_rls
FROM required r
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = r.table_name
ORDER BY r.table_name;

\echo '=== INFO: actual application columns ==='
SELECT c.relname AS table_name,
       a.attname AS column_name,
       format_type(a.atttypid, a.atttypmod) AS data_type,
       NOT a.attnotnull AS nullable
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid = c.oid
WHERE n.nspname = 'public'
  AND c.relname IN (
    'ticket_counters','profiles','issues','assignments','issue_updates',
    'issue_groups','issue_group_members','notifications','categories',
    'campus_locations','retained_issue_archives','profile_security_audit',
    'api_rate_limits'
  )
  AND c.relkind = 'r'
  AND a.attnum > 0
  AND NOT a.attisdropped
ORDER BY c.relname, a.attnum;

\echo '=== INFO: actual required enum labels ==='
SELECT t.typname, e.enumlabel
FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace
JOIN pg_enum e ON e.enumtypid = t.oid
WHERE n.nspname = 'public'
  AND t.typname IN (
    'user_role','issue_category','issue_priority','issue_status',
    'update_type','group_status','notification_type'
  )
ORDER BY t.typname, e.enumsortorder;

\echo '=== INFO: actual application constraints ==='
SELECT c.relname AS table_name, con.conname, con.contype,
       pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'ticket_counters','profiles','issues','assignments','issue_updates',
    'issue_groups','issue_group_members','notifications','categories',
    'campus_locations','retained_issue_archives','profile_security_audit',
    'api_rate_limits'
  )
ORDER BY c.relname, con.conname;

\echo '=== INFO: actual application and Storage policies ==='
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN (
         'ticket_counters','profiles','issues','assignments','issue_updates',
         'issue_groups','issue_group_members','notifications','categories',
         'campus_locations','retained_issue_archives','profile_security_audit',
         'api_rate_limits'
       ))
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;

\echo '=== INFO: actual security-critical functions ==='
SELECT p.proname, oidvectortypes(p.proargtypes) AS argument_types,
       pg_get_function_result(p.oid) AS result_type,
       pg_get_userbyid(p.proowner) AS owner,
       p.prosecdef AS security_definer,
       p.proconfig AS function_settings,
       p.proacl AS execute_acl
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
ORDER BY p.proname, oidvectortypes(p.proargtypes);

\echo '=== INFO: actual required triggers ==='
SELECT n.nspname AS table_schema, c.relname AS table_name, t.tgname,
       t.tgtype, t.tgenabled, pn.nspname AS function_schema, p.proname AS function_name
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_proc p ON p.oid = t.tgfoid
JOIN pg_namespace pn ON pn.oid = p.pronamespace
WHERE NOT t.tgisinternal
  AND t.tgname IN (
    'on_auth_user_created','tr_generate_ticket_number',
    'tr_protect_profile_insert_security','tr_protect_profile_security',
    'tr_protect_issue_insert_integrity','tr_protect_issue_integrity',
    'tr_log_issue_lifecycle','tr_prevent_audit_tampering',
    'tr_protect_notification_integrity','tr_archive_issue_before_delete',
    'tr_log_profile_security_change'
  )
ORDER BY t.tgname, n.nspname, c.relname;

\echo '=== FAIL-CLOSED ASSERTIONS ==='
DO $campusfix_verification$
DECLARE
  v_item RECORD;
  v_group_failures INTEGER;
  v_total_failures INTEGER := 0;
  v_actual_privilege BOOLEAN;
  v_expected_privilege BOOLEAN;
  v_bucket_found BOOLEAN;
  v_bucket_name TEXT;
  v_bucket_public BOOLEAN;
  v_bucket_size BIGINT;
  v_bucket_mimes TEXT[];
  v_actual_mimes TEXT[];
BEGIN
  RAISE NOTICE 'INFO: assertions are based on migrations 01-09 and the Supabase PostgreSQL catalogs.';

  v_group_failures := 0;
  FOR v_item IN
    SELECT e.table_name
    FROM (VALUES
      ('ticket_counters'),('profiles'),('issues'),('assignments'),('issue_updates'),
      ('issue_groups'),('issue_group_members'),('notifications'),('categories'),
      ('campus_locations'),('retained_issue_archives'),('profile_security_audit'),
      ('api_rate_limits')
    ) AS e(table_name)
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = e.table_name
        AND c.relkind = 'r'
    )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [required table] Missing required table public.%.', v_item.table_name;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [required tables] All 13 application tables exist.';
  END IF;

  IF to_regclass('auth.users') IS NULL THEN
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [dependency] Required relation auth.users is missing.';
  ELSE
    RAISE NOTICE 'PASS [dependency] Required relation auth.users exists.';
  END IF;

  IF to_regclass('storage.buckets') IS NULL THEN
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [dependency] Required relation storage.buckets is missing.';
  ELSE
    RAISE NOTICE 'PASS [dependency] Required relation storage.buckets exists.';
  END IF;

  IF to_regclass('storage.objects') IS NULL THEN
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [dependency] Required relation storage.objects is missing.';
  ELSE
    RAISE NOTICE 'PASS [dependency] Required relation storage.objects exists.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    WITH required(table_name, column_name, expected_type, expected_nullable) AS (
      VALUES
        ('ticket_counters','year','integer',FALSE),
        ('ticket_counters','current_val','bigint',FALSE),
        ('profiles','id','uuid',FALSE),
        ('profiles','email','text',FALSE),
        ('profiles','full_name','text',FALSE),
        ('profiles','role','user_role',FALSE),
        ('profiles','phone_number','text',TRUE),
        ('profiles','student_id_number','text',TRUE),
        ('profiles','department','text',TRUE),
        ('profiles','avatar_url','text',TRUE),
        ('profiles','created_at','timestamp with time zone',FALSE),
        ('profiles','updated_at','timestamp with time zone',FALSE),
        ('profiles','is_active','boolean',FALSE),
        ('issues','id','uuid',FALSE),
        ('issues','ticket_number','text',FALSE),
        ('issues','reporter_id','uuid',FALSE),
        ('issues','title','text',FALSE),
        ('issues','description','text',FALSE),
        ('issues','category','text',FALSE),
        ('issues','priority','issue_priority',FALSE),
        ('issues','status','issue_status',FALSE),
        ('issues','building','text',FALSE),
        ('issues','floor','text',FALSE),
        ('issues','room_or_area','text',FALSE),
        ('issues','coordinates','jsonb',TRUE),
        ('issues','photo_urls','text[]',FALSE),
        ('issues','ai_suggested_category','text',TRUE),
        ('issues','ai_suggested_priority','issue_priority',TRUE),
        ('issues','ai_summary','text',TRUE),
        ('issues','ai_suggested_department','text',TRUE),
        ('issues','ai_status','text',FALSE),
        ('issues','assigned_department','text',TRUE),
        ('issues','assigned_to_name','text',TRUE),
        ('issues','resolution_notes','text',TRUE),
        ('issues','resolution_photo_urls','text[]',FALSE),
        ('issues','resolved_at','timestamp with time zone',TRUE),
        ('issues','reopened_at','timestamp with time zone',TRUE),
        ('issues','reopened_reason','text',TRUE),
        ('issues','created_at','timestamp with time zone',FALSE),
        ('issues','updated_at','timestamp with time zone',FALSE),
        ('assignments','id','uuid',FALSE),
        ('assignments','issue_id','uuid',FALSE),
        ('assignments','department','text',FALSE),
        ('assignments','assigned_person_name','text',TRUE),
        ('assignments','assigned_person_contact','text',TRUE),
        ('assignments','assigned_by','uuid',FALSE),
        ('assignments','notes','text',TRUE),
        ('assignments','assigned_at','timestamp with time zone',FALSE),
        ('issue_updates','id','uuid',FALSE),
        ('issue_updates','issue_id','uuid',FALSE),
        ('issue_updates','author_id','uuid',TRUE),
        ('issue_updates','previous_status','issue_status',TRUE),
        ('issue_updates','new_status','issue_status',TRUE),
        ('issue_updates','update_type','update_type',FALSE),
        ('issue_updates','comment','text',TRUE),
        ('issue_updates','attachment_urls','text[]',FALSE),
        ('issue_updates','created_at','timestamp with time zone',FALSE),
        ('issue_updates','is_internal','boolean',FALSE),
        ('issue_updates','actor_context','text',FALSE),
        ('issue_groups','id','uuid',FALSE),
        ('issue_groups','primary_issue_id','uuid',FALSE),
        ('issue_groups','group_title','text',FALSE),
        ('issue_groups','ai_confidence_score','numeric(5,2)',TRUE),
        ('issue_groups','status','group_status',FALSE),
        ('issue_groups','created_by','uuid',TRUE),
        ('issue_groups','created_at','timestamp with time zone',FALSE),
        ('issue_groups','updated_at','timestamp with time zone',FALSE),
        ('issue_group_members','id','uuid',FALSE),
        ('issue_group_members','group_id','uuid',FALSE),
        ('issue_group_members','issue_id','uuid',FALSE),
        ('issue_group_members','added_at','timestamp with time zone',FALSE),
        ('notifications','id','uuid',FALSE),
        ('notifications','user_id','uuid',FALSE),
        ('notifications','issue_id','uuid',TRUE),
        ('notifications','title','text',FALSE),
        ('notifications','message','text',FALSE),
        ('notifications','type','notification_type',FALSE),
        ('notifications','is_read','boolean',FALSE),
        ('notifications','read_at','timestamp with time zone',TRUE),
        ('notifications','created_at','timestamp with time zone',FALSE),
        ('categories','id','uuid',FALSE),
        ('categories','code','text',FALSE),
        ('categories','name','text',FALSE),
        ('categories','description','text',TRUE),
        ('categories','default_department','text',TRUE),
        ('categories','is_active','boolean',FALSE),
        ('categories','sort_order','integer',FALSE),
        ('categories','created_by','uuid',TRUE),
        ('categories','created_at','timestamp with time zone',FALSE),
        ('categories','updated_at','timestamp with time zone',FALSE),
        ('campus_locations','id','uuid',FALSE),
        ('campus_locations','zone','text',FALSE),
        ('campus_locations','building','text',FALSE),
        ('campus_locations','floor','text',FALSE),
        ('campus_locations','room_or_area','text',FALSE),
        ('campus_locations','is_active','boolean',FALSE),
        ('campus_locations','created_by','uuid',TRUE),
        ('campus_locations','created_at','timestamp with time zone',FALSE),
        ('campus_locations','updated_at','timestamp with time zone',FALSE),
        ('retained_issue_archives','id','uuid',FALSE),
        ('retained_issue_archives','original_issue_id','uuid',FALSE),
        ('retained_issue_archives','reporter_id','uuid',TRUE),
        ('retained_issue_archives','issue_snapshot','jsonb',FALSE),
        ('retained_issue_archives','audit_snapshot','jsonb',FALSE),
        ('retained_issue_archives','deletion_actor_id','uuid',TRUE),
        ('retained_issue_archives','deletion_context','text',FALSE),
        ('retained_issue_archives','archived_at','timestamp with time zone',FALSE),
        ('profile_security_audit','id','uuid',FALSE),
        ('profile_security_audit','target_profile_id','uuid',FALSE),
        ('profile_security_audit','actor_id','uuid',TRUE),
        ('profile_security_audit','old_role','user_role',TRUE),
        ('profile_security_audit','new_role','user_role',TRUE),
        ('profile_security_audit','old_is_active','boolean',TRUE),
        ('profile_security_audit','new_is_active','boolean',TRUE),
        ('profile_security_audit','actor_context','text',FALSE),
        ('profile_security_audit','created_at','timestamp with time zone',FALSE),
        ('api_rate_limits','subject_id','uuid',FALSE),
        ('api_rate_limits','action','text',FALSE),
        ('api_rate_limits','window_started_at','timestamp with time zone',FALSE),
        ('api_rate_limits','request_count','integer',FALSE)
    )
    SELECT r.table_name, r.column_name
    FROM required r
    JOIN pg_class c ON c.relname = r.table_name AND c.relkind = 'r'
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    LEFT JOIN pg_attribute a
      ON a.attrelid = c.oid AND a.attname = r.column_name
     AND a.attnum > 0 AND NOT a.attisdropped
    WHERE a.attnum IS NULL
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [missing column] public.%.% is absent.', v_item.table_name, v_item.column_name;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [required columns] All 120 required columns exist.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    WITH required(table_name, column_name, expected_type, expected_nullable) AS (
      VALUES
        ('ticket_counters','year','integer',FALSE),
        ('ticket_counters','current_val','bigint',FALSE),
        ('profiles','id','uuid',FALSE),
        ('profiles','email','text',FALSE),
        ('profiles','full_name','text',FALSE),
        ('profiles','role','user_role',FALSE),
        ('profiles','phone_number','text',TRUE),
        ('profiles','student_id_number','text',TRUE),
        ('profiles','department','text',TRUE),
        ('profiles','avatar_url','text',TRUE),
        ('profiles','created_at','timestamp with time zone',FALSE),
        ('profiles','updated_at','timestamp with time zone',FALSE),
        ('profiles','is_active','boolean',FALSE),
        ('issues','id','uuid',FALSE),
        ('issues','ticket_number','text',FALSE),
        ('issues','reporter_id','uuid',FALSE),
        ('issues','title','text',FALSE),
        ('issues','description','text',FALSE),
        ('issues','category','text',FALSE),
        ('issues','priority','issue_priority',FALSE),
        ('issues','status','issue_status',FALSE),
        ('issues','building','text',FALSE),
        ('issues','floor','text',FALSE),
        ('issues','room_or_area','text',FALSE),
        ('issues','coordinates','jsonb',TRUE),
        ('issues','photo_urls','text[]',FALSE),
        ('issues','ai_suggested_category','text',TRUE),
        ('issues','ai_suggested_priority','issue_priority',TRUE),
        ('issues','ai_summary','text',TRUE),
        ('issues','ai_suggested_department','text',TRUE),
        ('issues','ai_status','text',FALSE),
        ('issues','assigned_department','text',TRUE),
        ('issues','assigned_to_name','text',TRUE),
        ('issues','resolution_notes','text',TRUE),
        ('issues','resolution_photo_urls','text[]',FALSE),
        ('issues','resolved_at','timestamp with time zone',TRUE),
        ('issues','reopened_at','timestamp with time zone',TRUE),
        ('issues','reopened_reason','text',TRUE),
        ('issues','created_at','timestamp with time zone',FALSE),
        ('issues','updated_at','timestamp with time zone',FALSE),
        ('assignments','id','uuid',FALSE),
        ('assignments','issue_id','uuid',FALSE),
        ('assignments','department','text',FALSE),
        ('assignments','assigned_person_name','text',TRUE),
        ('assignments','assigned_person_contact','text',TRUE),
        ('assignments','assigned_by','uuid',FALSE),
        ('assignments','notes','text',TRUE),
        ('assignments','assigned_at','timestamp with time zone',FALSE),
        ('issue_updates','id','uuid',FALSE),
        ('issue_updates','issue_id','uuid',FALSE),
        ('issue_updates','author_id','uuid',TRUE),
        ('issue_updates','previous_status','issue_status',TRUE),
        ('issue_updates','new_status','issue_status',TRUE),
        ('issue_updates','update_type','update_type',FALSE),
        ('issue_updates','comment','text',TRUE),
        ('issue_updates','attachment_urls','text[]',FALSE),
        ('issue_updates','created_at','timestamp with time zone',FALSE),
        ('issue_updates','is_internal','boolean',FALSE),
        ('issue_updates','actor_context','text',FALSE),
        ('issue_groups','id','uuid',FALSE),
        ('issue_groups','primary_issue_id','uuid',FALSE),
        ('issue_groups','group_title','text',FALSE),
        ('issue_groups','ai_confidence_score','numeric(5,2)',TRUE),
        ('issue_groups','status','group_status',FALSE),
        ('issue_groups','created_by','uuid',TRUE),
        ('issue_groups','created_at','timestamp with time zone',FALSE),
        ('issue_groups','updated_at','timestamp with time zone',FALSE),
        ('issue_group_members','id','uuid',FALSE),
        ('issue_group_members','group_id','uuid',FALSE),
        ('issue_group_members','issue_id','uuid',FALSE),
        ('issue_group_members','added_at','timestamp with time zone',FALSE),
        ('notifications','id','uuid',FALSE),
        ('notifications','user_id','uuid',FALSE),
        ('notifications','issue_id','uuid',TRUE),
        ('notifications','title','text',FALSE),
        ('notifications','message','text',FALSE),
        ('notifications','type','notification_type',FALSE),
        ('notifications','is_read','boolean',FALSE),
        ('notifications','read_at','timestamp with time zone',TRUE),
        ('notifications','created_at','timestamp with time zone',FALSE),
        ('categories','id','uuid',FALSE),
        ('categories','code','text',FALSE),
        ('categories','name','text',FALSE),
        ('categories','description','text',TRUE),
        ('categories','default_department','text',TRUE),
        ('categories','is_active','boolean',FALSE),
        ('categories','sort_order','integer',FALSE),
        ('categories','created_by','uuid',TRUE),
        ('categories','created_at','timestamp with time zone',FALSE),
        ('categories','updated_at','timestamp with time zone',FALSE),
        ('campus_locations','id','uuid',FALSE),
        ('campus_locations','zone','text',FALSE),
        ('campus_locations','building','text',FALSE),
        ('campus_locations','floor','text',FALSE),
        ('campus_locations','room_or_area','text',FALSE),
        ('campus_locations','is_active','boolean',FALSE),
        ('campus_locations','created_by','uuid',TRUE),
        ('campus_locations','created_at','timestamp with time zone',FALSE),
        ('campus_locations','updated_at','timestamp with time zone',FALSE),
        ('retained_issue_archives','id','uuid',FALSE),
        ('retained_issue_archives','original_issue_id','uuid',FALSE),
        ('retained_issue_archives','reporter_id','uuid',TRUE),
        ('retained_issue_archives','issue_snapshot','jsonb',FALSE),
        ('retained_issue_archives','audit_snapshot','jsonb',FALSE),
        ('retained_issue_archives','deletion_actor_id','uuid',TRUE),
        ('retained_issue_archives','deletion_context','text',FALSE),
        ('retained_issue_archives','archived_at','timestamp with time zone',FALSE),
        ('profile_security_audit','id','uuid',FALSE),
        ('profile_security_audit','target_profile_id','uuid',FALSE),
        ('profile_security_audit','actor_id','uuid',TRUE),
        ('profile_security_audit','old_role','user_role',TRUE),
        ('profile_security_audit','new_role','user_role',TRUE),
        ('profile_security_audit','old_is_active','boolean',TRUE),
        ('profile_security_audit','new_is_active','boolean',TRUE),
        ('profile_security_audit','actor_context','text',FALSE),
        ('profile_security_audit','created_at','timestamp with time zone',FALSE),
        ('api_rate_limits','subject_id','uuid',FALSE),
        ('api_rate_limits','action','text',FALSE),
        ('api_rate_limits','window_started_at','timestamp with time zone',FALSE),
        ('api_rate_limits','request_count','integer',FALSE)
    )
    SELECT r.table_name, r.column_name,
           r.expected_type, r.expected_nullable,
           format_type(a.atttypid, a.atttypmod) AS actual_type,
           NOT a.attnotnull AS actual_nullable
    FROM required r
    JOIN pg_class c ON c.relname = r.table_name AND c.relkind = 'r'
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    JOIN pg_attribute a
      ON a.attrelid = c.oid AND a.attname = r.column_name
     AND a.attnum > 0 AND NOT a.attisdropped
    WHERE format_type(a.atttypid, a.atttypmod) IS DISTINCT FROM r.expected_type
       OR (NOT a.attnotnull) IS DISTINCT FROM r.expected_nullable
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [column definition] public.%.% expected type %, nullable %; found type %, nullable %.',
      v_item.table_name, v_item.column_name, v_item.expected_type, v_item.expected_nullable,
      v_item.actual_type, v_item.actual_nullable;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [column definitions] Required column types and nullability match.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    SELECT e.type_name
    FROM (VALUES
      ('user_role'),('issue_category'),('issue_priority'),('issue_status'),
      ('update_type'),('group_status'),('notification_type')
    ) AS e(type_name)
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public' AND t.typname = e.type_name AND t.typtype = 'e'
    )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [enum type] Missing required enum public.%.', v_item.type_name;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [enum types] All 7 required enum types exist.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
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
        ('issue_status','APPROVED'),
        ('update_type','STATUS_CHANGE'),('update_type','ASSIGNMENT'),
        ('update_type','NOTE'),('update_type','REOPEN'),('update_type','RESOLUTION'),
        ('group_status','PROPOSED'),('group_status','CONFIRMED'),
        ('group_status','DISMISSED'),
        ('notification_type','STATUS_UPDATE'),('notification_type','NEW_ASSIGNMENT'),
        ('notification_type','ISSUE_RESOLVED'),('notification_type','REOPENED'),
        ('notification_type','SYSTEM')
    )
    SELECT r.type_name, r.label
    FROM required r
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      JOIN pg_enum e ON e.enumtypid = t.oid
      WHERE n.nspname = 'public' AND t.typname = r.type_name AND e.enumlabel = r.label
    )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [enum label] Missing required enum label public.%.%.', v_item.type_name, v_item.label;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [enum labels] All 36 required enum labels exist.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    SELECT t.typname AS type_name, e.enumlabel AS label
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    JOIN pg_enum e ON e.enumtypid = t.oid
    WHERE n.nspname = 'public'
      AND (
        (t.typname = 'user_role' AND e.enumlabel NOT IN ('STUDENT','ADMIN'))
        OR (t.typname = 'issue_category' AND e.enumlabel NOT IN (
          'ELECTRICAL','PLUMBING','NETWORK','CLASSROOM_EQUIPMENT',
          'FURNITURE','SANITATION','WATER_SUPPLY','OTHER'
        ))
        OR (t.typname = 'issue_priority' AND e.enumlabel NOT IN ('LOW','MEDIUM','HIGH','URGENT'))
        OR (t.typname = 'issue_status' AND e.enumlabel NOT IN (
          'REPORTED','ACKNOWLEDGED','ASSIGNED','IN_PROGRESS','RESOLVED',
          'REJECTED','REOPENED','UNDER_REVIEW','APPROVED'
        ))
        OR (t.typname = 'update_type' AND e.enumlabel NOT IN (
          'STATUS_CHANGE','ASSIGNMENT','NOTE','REOPEN','RESOLUTION'
        ))
        OR (t.typname = 'group_status' AND e.enumlabel NOT IN ('PROPOSED','CONFIRMED','DISMISSED'))
        OR (t.typname = 'notification_type' AND e.enumlabel NOT IN (
          'STATUS_UPDATE','NEW_ASSIGNMENT','ISSUE_RESOLVED','REOPENED','SYSTEM'
        ))
      )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [unexpected enum label] public.%.% is not defined by migrations 01-09.',
      v_item.type_name, v_item.label;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [unexpected enum labels] No additional labels exist on required enums.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    WITH expected(table_name, constraint_name, constraint_type, definition_1, definition_2) AS (
      VALUES
        ('ticket_counters','ticket_counters_pkey','p','PRIMARYKEY(year)',NULL::text),
        ('profiles','profiles_pkey','p','PRIMARYKEY(id)',NULL),
        ('profiles','profiles_email_key','u','UNIQUE(email)',NULL),
        ('profiles','profiles_id_fkey','f','FOREIGNKEY(id)REFERENCESauth.users(id)ONDELETECASCADE',NULL),
        ('issues','issues_pkey','p','PRIMARYKEY(id)',NULL),
        ('issues','issues_ticket_number_key','u','UNIQUE(ticket_number)',NULL),
        ('issues','issues_reporter_id_fkey','f','FOREIGNKEY(reporter_id)REFERENCESprofiles(id)ONDELETECASCADE',NULL),
        ('issues','issues_title_check','c','CHECK(((char_length(title)>=5)AND(char_length(title)<=200)))',NULL),
        ('issues','issues_description_check','c','CHECK((char_length(description)>=10))',NULL),
        ('issues','issues_ai_status_check','c','CHECK((ai_status=ANY(ARRAY[''PENDING''::text,''COMPLETED''::text,''UNAVAILABLE''::text,''OVERRIDDEN''::text])))',NULL),
        ('issues','issues_category_fkey','f','FOREIGNKEY(category)REFERENCEScategories(code)ONUPDATECASCADE','FOREIGNKEY(category)REFERENCEScategories(code)ONUPDATECASCADEONDELETERESTRICT'),
        ('issues','issues_ai_suggested_category_fkey','f','FOREIGNKEY(ai_suggested_category)REFERENCEScategories(code)ONUPDATECASCADEONDELETESETNULL',NULL),
        ('assignments','assignments_pkey','p','PRIMARYKEY(id)',NULL),
        ('assignments','assignments_issue_id_fkey','f','FOREIGNKEY(issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('assignments','assignments_assigned_by_fkey','f','FOREIGNKEY(assigned_by)REFERENCESprofiles(id)',NULL),
        ('issue_updates','issue_updates_pkey','p','PRIMARYKEY(id)',NULL),
        ('issue_updates','issue_updates_issue_id_fkey','f','FOREIGNKEY(issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('issue_updates','issue_updates_author_id_fkey','f','FOREIGNKEY(author_id)REFERENCESprofiles(id)',NULL),
        ('issue_updates','issue_updates_actor_context_check','c','CHECK((actor_context=ANY(ARRAY[''USER''::text,''SYSTEM_SERVICE''::text])))',NULL),
        ('issue_groups','issue_groups_pkey','p','PRIMARYKEY(id)',NULL),
        ('issue_groups','issue_groups_primary_issue_id_fkey','f','FOREIGNKEY(primary_issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('issue_groups','issue_groups_created_by_fkey','f','FOREIGNKEY(created_by)REFERENCESprofiles(id)',NULL),
        ('issue_groups','issue_groups_ai_confidence_score_check','c','CHECK(((ai_confidence_score>=(0)::numeric)AND(ai_confidence_score<=(100)::numeric)))',NULL),
        ('issue_group_members','issue_group_members_pkey','p','PRIMARYKEY(id)',NULL),
        ('issue_group_members','issue_group_members_group_id_fkey','f','FOREIGNKEY(group_id)REFERENCESissue_groups(id)ONDELETECASCADE',NULL),
        ('issue_group_members','issue_group_members_issue_id_fkey','f','FOREIGNKEY(issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('issue_group_members','uq_group_issue','u','UNIQUE(group_id,issue_id)',NULL),
        ('notifications','notifications_pkey','p','PRIMARYKEY(id)',NULL),
        ('notifications','notifications_user_id_fkey','f','FOREIGNKEY(user_id)REFERENCESprofiles(id)ONDELETECASCADE',NULL),
        ('notifications','notifications_issue_id_fkey','f','FOREIGNKEY(issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('categories','categories_pkey','p','PRIMARYKEY(id)',NULL),
        ('categories','categories_code_key','u','UNIQUE(code)',NULL),
        ('categories','categories_code_check','c','CHECK((code~''^[A-Z0-9_]{2,50}$''::text))',NULL),
        ('categories','categories_name_check','c','CHECK(((char_length(TRIM(BOTHFROMname))>=2)AND(char_length(name)<=80)))',NULL),
        ('categories','categories_created_by_fkey','f','FOREIGNKEY(created_by)REFERENCESprofiles(id)ONDELETESETNULL',NULL),
        ('campus_locations','campus_locations_pkey','p','PRIMARYKEY(id)',NULL),
        ('campus_locations','uq_campus_location','u','UNIQUE(building,floor,room_or_area)',NULL),
        ('campus_locations','campus_locations_zone_check','c','CHECK((char_length(TRIM(BOTHFROMzone))>=2))',NULL),
        ('campus_locations','campus_locations_building_check','c','CHECK((char_length(TRIM(BOTHFROMbuilding))>=2))',NULL),
        ('campus_locations','campus_locations_floor_check','c','CHECK((char_length(TRIM(BOTHFROMfloor))>=1))',NULL),
        ('campus_locations','campus_locations_room_or_area_check','c','CHECK((char_length(TRIM(BOTHFROMroom_or_area))>=1))',NULL),
        ('campus_locations','campus_locations_created_by_fkey','f','FOREIGNKEY(created_by)REFERENCESprofiles(id)ONDELETESETNULL',NULL),
        ('retained_issue_archives','retained_issue_archives_pkey','p','PRIMARYKEY(id)',NULL),
        ('retained_issue_archives','retained_issue_archives_deletion_context_check','c','CHECK((deletion_context=ANY(ARRAY[''USER''::text,''SYSTEM_SERVICE''::text])))',NULL),
        ('profile_security_audit','profile_security_audit_pkey','p','PRIMARYKEY(id)',NULL),
        ('profile_security_audit','profile_security_audit_actor_context_check','c','CHECK((actor_context=ANY(ARRAY[''USER''::text,''SYSTEM_SERVICE''::text])))',NULL),
        ('api_rate_limits','api_rate_limits_pkey','p','PRIMARYKEY(subject_id,action,window_started_at)',NULL),
        ('api_rate_limits','api_rate_limits_action_check','c','CHECK((action=ANY(ARRAY[''issue_create''::text,''attachment_upload''::text,''ai_triage''::text,''issue_reopen''::text])))',NULL),
        ('api_rate_limits','api_rate_limits_request_count_check','c','CHECK((request_count>0))',NULL)
    )
    SELECT e.table_name, e.constraint_name
    FROM expected e
    LEFT JOIN pg_class c
      ON c.relname = e.table_name
     AND c.relkind = 'r'
     AND c.relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
    LEFT JOIN pg_constraint con
      ON con.conrelid = c.oid AND con.conname = e.constraint_name
    WHERE con.oid IS NULL
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [missing constraint] public.%.% is missing.', v_item.table_name, v_item.constraint_name;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [required constraints] All 49 required constraints exist.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    WITH expected(table_name, constraint_name, constraint_type, definition_1, definition_2) AS (
      VALUES
        ('ticket_counters','ticket_counters_pkey','p','PRIMARYKEY(year)',NULL::text),
        ('profiles','profiles_pkey','p','PRIMARYKEY(id)',NULL),
        ('profiles','profiles_email_key','u','UNIQUE(email)',NULL),
        ('profiles','profiles_id_fkey','f','FOREIGNKEY(id)REFERENCESauth.users(id)ONDELETECASCADE',NULL),
        ('issues','issues_pkey','p','PRIMARYKEY(id)',NULL),
        ('issues','issues_ticket_number_key','u','UNIQUE(ticket_number)',NULL),
        ('issues','issues_reporter_id_fkey','f','FOREIGNKEY(reporter_id)REFERENCESprofiles(id)ONDELETECASCADE',NULL),
        ('issues','issues_title_check','c','CHECK(((char_length(title)>=5)AND(char_length(title)<=200)))',NULL),
        ('issues','issues_description_check','c','CHECK((char_length(description)>=10))',NULL),
        ('issues','issues_ai_status_check','c','CHECK((ai_status=ANY(ARRAY[''PENDING''::text,''COMPLETED''::text,''UNAVAILABLE''::text,''OVERRIDDEN''::text])))',NULL),
        -- Migration 05 creates ON UPDATE CASCADE; Migration 09 may add ON DELETE RESTRICT
        -- when restoring a missing FK on an existing partial schema. Both are intentional.
        ('issues','issues_category_fkey','f','FOREIGNKEY(category)REFERENCEScategories(code)ONUPDATECASCADE','FOREIGNKEY(category)REFERENCEScategories(code)ONUPDATECASCADEONDELETERESTRICT'),
        ('issues','issues_ai_suggested_category_fkey','f','FOREIGNKEY(ai_suggested_category)REFERENCEScategories(code)ONUPDATECASCADEONDELETESETNULL',NULL),
        ('assignments','assignments_pkey','p','PRIMARYKEY(id)',NULL),
        ('assignments','assignments_issue_id_fkey','f','FOREIGNKEY(issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('assignments','assignments_assigned_by_fkey','f','FOREIGNKEY(assigned_by)REFERENCESprofiles(id)',NULL),
        ('issue_updates','issue_updates_pkey','p','PRIMARYKEY(id)',NULL),
        ('issue_updates','issue_updates_issue_id_fkey','f','FOREIGNKEY(issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('issue_updates','issue_updates_author_id_fkey','f','FOREIGNKEY(author_id)REFERENCESprofiles(id)',NULL),
        ('issue_updates','issue_updates_actor_context_check','c','CHECK((actor_context=ANY(ARRAY[''USER''::text,''SYSTEM_SERVICE''::text])))',NULL),
        ('issue_groups','issue_groups_pkey','p','PRIMARYKEY(id)',NULL),
        ('issue_groups','issue_groups_primary_issue_id_fkey','f','FOREIGNKEY(primary_issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('issue_groups','issue_groups_created_by_fkey','f','FOREIGNKEY(created_by)REFERENCESprofiles(id)',NULL),
        ('issue_groups','issue_groups_ai_confidence_score_check','c','CHECK(((ai_confidence_score>=(0)::numeric)AND(ai_confidence_score<=(100)::numeric)))',NULL),
        ('issue_group_members','issue_group_members_pkey','p','PRIMARYKEY(id)',NULL),
        ('issue_group_members','issue_group_members_group_id_fkey','f','FOREIGNKEY(group_id)REFERENCESissue_groups(id)ONDELETECASCADE',NULL),
        ('issue_group_members','issue_group_members_issue_id_fkey','f','FOREIGNKEY(issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('issue_group_members','uq_group_issue','u','UNIQUE(group_id,issue_id)',NULL),
        ('notifications','notifications_pkey','p','PRIMARYKEY(id)',NULL),
        ('notifications','notifications_user_id_fkey','f','FOREIGNKEY(user_id)REFERENCESprofiles(id)ONDELETECASCADE',NULL),
        ('notifications','notifications_issue_id_fkey','f','FOREIGNKEY(issue_id)REFERENCESissues(id)ONDELETECASCADE',NULL),
        ('categories','categories_pkey','p','PRIMARYKEY(id)',NULL),
        ('categories','categories_code_key','u','UNIQUE(code)',NULL),
        ('categories','categories_code_check','c','CHECK((code~''^[A-Z0-9_]{2,50}$''::text))',NULL),
        ('categories','categories_name_check','c','CHECK(((char_length(TRIM(BOTHFROMname))>=2)AND(char_length(name)<=80)))',NULL),
        ('categories','categories_created_by_fkey','f','FOREIGNKEY(created_by)REFERENCESprofiles(id)ONDELETESETNULL',NULL),
        ('campus_locations','campus_locations_pkey','p','PRIMARYKEY(id)',NULL),
        ('campus_locations','uq_campus_location','u','UNIQUE(building,floor,room_or_area)',NULL),
        ('campus_locations','campus_locations_zone_check','c','CHECK((char_length(TRIM(BOTHFROMzone))>=2))',NULL),
        ('campus_locations','campus_locations_building_check','c','CHECK((char_length(TRIM(BOTHFROMbuilding))>=2))',NULL),
        ('campus_locations','campus_locations_floor_check','c','CHECK((char_length(TRIM(BOTHFROMfloor))>=1))',NULL),
        ('campus_locations','campus_locations_room_or_area_check','c','CHECK((char_length(TRIM(BOTHFROMroom_or_area))>=1))',NULL),
        ('campus_locations','campus_locations_created_by_fkey','f','FOREIGNKEY(created_by)REFERENCESprofiles(id)ONDELETESETNULL',NULL),
        ('retained_issue_archives','retained_issue_archives_pkey','p','PRIMARYKEY(id)',NULL),
        ('retained_issue_archives','retained_issue_archives_deletion_context_check','c','CHECK((deletion_context=ANY(ARRAY[''USER''::text,''SYSTEM_SERVICE''::text])))',NULL),
        ('profile_security_audit','profile_security_audit_pkey','p','PRIMARYKEY(id)',NULL),
        ('profile_security_audit','profile_security_audit_actor_context_check','c','CHECK((actor_context=ANY(ARRAY[''USER''::text,''SYSTEM_SERVICE''::text])))',NULL),
        ('api_rate_limits','api_rate_limits_pkey','p','PRIMARYKEY(subject_id,action,window_started_at)',NULL),
        ('api_rate_limits','api_rate_limits_action_check','c','CHECK((action=ANY(ARRAY[''issue_create''::text,''attachment_upload''::text,''ai_triage''::text,''issue_reopen''::text])))',NULL),
        ('api_rate_limits','api_rate_limits_request_count_check','c','CHECK((request_count>0))',NULL)
    )
    SELECT e.table_name, e.constraint_name, e.constraint_type,
           e.definition_1, e.definition_2, con.contype AS actual_type,
           regexp_replace(pg_get_constraintdef(con.oid), '[[:space:]"]', '', 'g') AS actual_definition
    FROM expected e
    JOIN pg_class c ON c.relname = e.table_name AND c.relkind = 'r'
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    JOIN pg_constraint con ON con.conrelid = c.oid AND con.conname = e.constraint_name
    CROSS JOIN LATERAL (
      SELECT COALESCE(string_agg(
        CASE WHEN token[1] LIKE '''%' OR token[1] LIKE '"%' THEN token[1]
             ELSE regexp_replace(token[1], '[[:space:]]', '', 'g')
        END,
        '' ORDER BY ordinal
      ), '') AS definition
      FROM regexp_matches(
        pg_get_constraintdef(con.oid),
        $constraint_tokens$'(?:[^']|'')*'|"(?:[^"]|"")*"|[^'"]+$constraint_tokens$,
        'g'
      ) WITH ORDINALITY AS parts(token, ordinal)
    ) normalized
    WHERE con.contype IS DISTINCT FROM e.constraint_type
       OR (
         normalized.definition IS DISTINCT FROM e.definition_1
         AND normalized.definition IS DISTINCT FROM e.definition_2
       )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [constraint definition] public.%.% expected type %, definition %; found type %, definition %.',
      v_item.table_name, v_item.constraint_name, v_item.constraint_type,
      v_item.definition_1, v_item.actual_type, v_item.actual_definition;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [constraint definitions] Required key, foreign-key, and check definitions match.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    SELECT e.table_name
    FROM (VALUES
      ('ticket_counters'),('profiles'),('issues'),('assignments'),('issue_updates'),
      ('issue_groups'),('issue_group_members'),('notifications'),('categories'),
      ('campus_locations'),('retained_issue_archives'),('profile_security_audit'),
      ('api_rate_limits')
    ) AS e(table_name)
    JOIN pg_class c ON c.relname = e.table_name AND c.relkind = 'r'
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    WHERE c.relrowsecurity IS DISTINCT FROM TRUE
       OR c.relforcerowsecurity IS DISTINCT FROM FALSE
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [RLS] public.% must have RLS enabled and FORCE RLS disabled; migrations enable but do not force RLS.',
      v_item.table_name;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [RLS] All 13 application tables have RLS enabled; none has unexpected FORCE RLS.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    -- Compare SQL tokens so formatting is ignored while literals, quoted
    -- identifiers, keyword boundaries, and identifier case remain exact.
    WITH expected(schema_name, table_name, policy_name, command, permissive, roles, using_expr, check_expr) AS (
      VALUES
        ('public','profiles','profiles_select_policy','SELECT','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified() AND ((auth.uid() = id) OR is_admin()))$q$, ''),
        ('public','profiles','profiles_update_policy','UPDATE','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified() AND ((auth.uid() = id) OR is_admin()))$q$,
          $q$(is_current_user_active_verified() AND ((auth.uid() = id) OR is_admin()))$q$),
        ('public','profiles','profiles_insert_policy','INSERT','PERMISSIVE','{authenticated}',
          '', $q$is_admin()$q$),
        ('public','issues','issues_select_policy','SELECT','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified() AND ((auth.uid() = reporter_id) OR is_admin()))$q$, ''),
        ('public','issues','issues_insert_policy','INSERT','PERMISSIVE','{authenticated}',
          '',
          $q$(is_current_user_active_verified() AND (auth.uid() = reporter_id) AND (status = 'REPORTED'::issue_status) AND (assigned_department IS NULL) AND (assigned_to_name IS NULL) AND (resolution_notes IS NULL) AND (resolution_photo_urls = '{}'::text[]))$q$),
        ('public','issues','issues_update_policy','UPDATE','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified() AND (is_admin() OR ((auth.uid() = reporter_id) AND (status = ANY (ARRAY['RESOLVED'::issue_status, 'REPORTED'::issue_status])))))$q$,
          $q$(is_current_user_active_verified() AND (is_admin() OR ((auth.uid() = reporter_id) AND (status = ANY (ARRAY['REOPENED'::issue_status, 'REPORTED'::issue_status])))))$q$),
        ('public','issues','issues_delete_policy','DELETE','PERMISSIVE','{authenticated}',
          $q$false$q$, ''),
        ('public','assignments','assignments_select_policy','SELECT','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified() AND (is_admin() OR (EXISTS ( SELECT 1
   FROM issues
  WHERE ((issues.id = assignments.issue_id) AND (issues.reporter_id = auth.uid()))))))$q$, ''),
        ('public','assignments','assignments_admin_manage_policy','ALL','PERMISSIVE','{authenticated}',
          $q$is_admin()$q$, $q$is_admin()$q$),
        ('public','issue_updates','updates_select_policy','SELECT','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified() AND (is_admin() OR ((is_internal IS FALSE) AND (EXISTS ( SELECT 1
   FROM issues
  WHERE ((issues.id = issue_updates.issue_id) AND (issues.reporter_id = auth.uid())))))))$q$, ''),
        ('public','issue_updates','updates_insert_policy','INSERT','PERMISSIVE','{authenticated}',
          '', $q$false$q$),
        ('public','issue_groups','groups_admin_policy','ALL','PERMISSIVE','{authenticated}',
          $q$is_admin()$q$, $q$is_admin()$q$),
        ('public','issue_group_members','group_members_admin_policy','ALL','PERMISSIVE','{authenticated}',
          $q$is_admin()$q$, $q$is_admin()$q$),
        ('public','notifications','notifications_select_policy','SELECT','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified()AND(auth.uid()=user_id))$q$, ''),
        ('public','notifications','notifications_update_policy','UPDATE','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified()AND(auth.uid()=user_id))$q$,
          $q$(is_current_user_active_verified()AND(auth.uid()=user_id))$q$),
        ('public','notifications','notifications_delete_policy','DELETE','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified()AND(auth.uid()=user_id))$q$, ''),
        ('public','notifications','notifications_insert_policy','INSERT','PERMISSIVE','{authenticated}',
          '', $q$is_admin()$q$),
        ('public','categories','categories_select_policy','SELECT','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified() AND ((is_active IS TRUE) OR is_admin()))$q$, ''),
        ('public','categories','categories_admin_manage_policy','ALL','PERMISSIVE','{authenticated}',
          $q$is_admin()$q$, $q$is_admin()$q$),
        ('public','campus_locations','locations_select_policy','SELECT','PERMISSIVE','{authenticated}',
          $q$(is_current_user_active_verified() AND ((is_active IS TRUE) OR is_admin()))$q$, ''),
        ('public','campus_locations','locations_admin_manage_policy','ALL','PERMISSIVE','{authenticated}',
          $q$is_admin()$q$, $q$is_admin()$q$),
        ('storage','objects','issue_attachments_insert','INSERT','PERMISSIVE','{authenticated}',
          '',
          $q$((bucket_id = 'issue-attachments'::text) AND (name ~ '^issues/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[A-Za-z0-9._-]+$'::text) AND (POSITION(('..'::text) IN (name)) = 0) AND is_current_user_active_verified() AND (is_admin() OR (EXISTS ( SELECT 1
   FROM issues
  WHERE (((issues.id)::text = (storage.foldername(objects.name))[2]) AND (issues.reporter_id = auth.uid()) AND (issues.status = 'REPORTED'::issue_status))))))$q$),
        ('storage','objects','issue_attachments_select','SELECT','PERMISSIVE','{authenticated}',
          $q$((bucket_id = 'issue-attachments'::text) AND (name ~ '^issues/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[A-Za-z0-9._-]+$'::text) AND (POSITION(('..'::text) IN (name)) = 0) AND is_current_user_active_verified() AND (is_admin() OR (EXISTS ( SELECT 1
   FROM issues
  WHERE (((issues.id)::text = (storage.foldername(objects.name))[2]) AND (issues.reporter_id = auth.uid()))))))$q$, ''),
        ('storage','objects','issue_attachments_delete','DELETE','PERMISSIVE','{authenticated}',
          $q$((bucket_id = 'issue-attachments'::text) AND is_admin() AND (name ~ '^issues/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[A-Za-z0-9._-]+$'::text) AND (POSITION(('..'::text) IN (name)) = 0))$q$, '')
    )
    SELECT e.schema_name, e.table_name, e.policy_name, e.command, e.permissive,
           e.roles, expected_using.expression AS using_expr,
           expected_check.expression AS check_expr,
           p.policyname AS actual_policy,
           p.cmd AS actual_command, p.permissive AS actual_permissive,
           p.roles::text AS actual_roles,
           normalized_using.expression AS actual_using,
           normalized_check.expression AS actual_check
    FROM expected e
    CROSS JOIN LATERAL (
      SELECT COALESCE(string_agg(token[1], chr(31) ORDER BY ordinal)
        FILTER (WHERE token[1] !~ '^[[:space:]]+$'), '') AS expression
      FROM regexp_matches(
        e.using_expr,
        $policy_tokens$'(?:[^']|'')*'|"(?:[^"]|"")*"|[A-Za-z_][A-Za-z_0-9$]*|[0-9]+(?:\.[0-9]*)?(?:[eE][+-]?[0-9]+)?|::|[-+*/<>=~!@#%^&|`?]+|[[:punct:]]|[[:space:]]+|.$policy_tokens$,
        'g'
      ) WITH ORDINALITY AS parts(token, ordinal)
    ) expected_using
    CROSS JOIN LATERAL (
      SELECT COALESCE(string_agg(token[1], chr(31) ORDER BY ordinal)
        FILTER (WHERE token[1] !~ '^[[:space:]]+$'), '') AS expression
      FROM regexp_matches(
        e.check_expr,
        $policy_tokens$'(?:[^']|'')*'|"(?:[^"]|"")*"|[A-Za-z_][A-Za-z_0-9$]*|[0-9]+(?:\.[0-9]*)?(?:[eE][+-]?[0-9]+)?|::|[-+*/<>=~!@#%^&|`?]+|[[:punct:]]|[[:space:]]+|.$policy_tokens$,
        'g'
      ) WITH ORDINALITY AS parts(token, ordinal)
    ) expected_check
    LEFT JOIN pg_policies p
      ON p.schemaname = e.schema_name
     AND p.tablename = e.table_name
     AND p.policyname = e.policy_name
    CROSS JOIN LATERAL (
      SELECT COALESCE(string_agg(token[1], chr(31) ORDER BY ordinal)
        FILTER (WHERE token[1] !~ '^[[:space:]]+$'), '') AS expression
      FROM regexp_matches(
        COALESCE(p.qual, ''),
        $policy_tokens$'(?:[^']|'')*'|"(?:[^"]|"")*"|[A-Za-z_][A-Za-z_0-9$]*|[0-9]+(?:\.[0-9]*)?(?:[eE][+-]?[0-9]+)?|::|[-+*/<>=~!@#%^&|`?]+|[[:punct:]]|[[:space:]]+|.$policy_tokens$,
        'g'
      ) WITH ORDINALITY AS parts(token, ordinal)
    ) normalized_using
    CROSS JOIN LATERAL (
      SELECT COALESCE(string_agg(token[1], chr(31) ORDER BY ordinal)
        FILTER (WHERE token[1] !~ '^[[:space:]]+$'), '') AS expression
      FROM regexp_matches(
        COALESCE(p.with_check, ''),
        $policy_tokens$'(?:[^']|'')*'|"(?:[^"]|"")*"|[A-Za-z_][A-Za-z_0-9$]*|[0-9]+(?:\.[0-9]*)?(?:[eE][+-]?[0-9]+)?|::|[-+*/<>=~!@#%^&|`?]+|[[:punct:]]|[[:space:]]+|.$policy_tokens$,
        'g'
      ) WITH ORDINALITY AS parts(token, ordinal)
    ) normalized_check
    WHERE p.policyname IS NULL
       OR p.cmd IS DISTINCT FROM e.command
       OR p.permissive IS DISTINCT FROM e.permissive
       OR p.roles::text IS DISTINCT FROM e.roles
       OR normalized_using.expression IS DISTINCT FROM expected_using.expression
       OR normalized_check.expression IS DISTINCT FROM expected_check.expression
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    IF v_item.actual_policy IS NULL THEN
      RAISE NOTICE 'FAIL [missing policy] %.%.% is missing.',
        v_item.schema_name, v_item.table_name, v_item.policy_name;
    ELSE
      RAISE NOTICE 'FAIL [policy definition] %.%.% expected command %, permissive %, roles %, USING %, WITH CHECK %; found command %, permissive %, roles %, USING %, WITH CHECK %.',
        v_item.schema_name, v_item.table_name, v_item.policy_name,
        v_item.command, v_item.permissive, v_item.roles, v_item.using_expr, v_item.check_expr,
        v_item.actual_command, v_item.actual_permissive, v_item.actual_roles,
        v_item.actual_using, v_item.actual_check;
    END IF;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [policy definitions] All 21 application and 3 Storage policies match their tables, commands, roles, mode, USING, and WITH CHECK expressions.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    SELECT p.schemaname, p.tablename, p.policyname
    FROM pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename IN (
        'ticket_counters','profiles','issues','assignments','issue_updates',
        'issue_groups','issue_group_members','notifications','categories',
        'campus_locations','retained_issue_archives','profile_security_audit',
        'api_rate_limits'
      )
      AND NOT (
        (p.tablename,p.policyname) IN (
          ('profiles','profiles_select_policy'),('profiles','profiles_update_policy'),
          ('profiles','profiles_insert_policy'),('issues','issues_select_policy'),
          ('issues','issues_insert_policy'),('issues','issues_update_policy'),
          ('issues','issues_delete_policy'),('assignments','assignments_select_policy'),
          ('assignments','assignments_admin_manage_policy'),('issue_updates','updates_select_policy'),
          ('issue_updates','updates_insert_policy'),('issue_groups','groups_admin_policy'),
          ('issue_group_members','group_members_admin_policy'),
          ('notifications','notifications_select_policy'),('notifications','notifications_update_policy'),
          ('notifications','notifications_delete_policy'),('notifications','notifications_insert_policy'),
          ('categories','categories_select_policy'),('categories','categories_admin_manage_policy'),
          ('campus_locations','locations_select_policy'),('campus_locations','locations_admin_manage_policy')
        )
      )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [unexpected public policy] %.%.% is not defined by migrations 01-09.',
      v_item.schemaname, v_item.tablename, v_item.policyname;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [unexpected public policies] No extra policies exist on the 13 application tables.';
  END IF;

  v_group_failures := 0;
  IF to_regclass('storage.objects') IS NOT NULL THEN
    -- Migrations 01-09 define exactly these three policies. Reject all extras;
    -- unrelated bucket policies require an explicit exact-definition allowlist.
    FOR v_item IN
      SELECT p.policyname
      FROM pg_policies p
      WHERE p.schemaname = 'storage'
        AND p.tablename = 'objects'
        AND p.policyname NOT IN (
          'issue_attachments_insert','issue_attachments_select','issue_attachments_delete'
        )
    LOOP
      v_group_failures := v_group_failures + 1;
      v_total_failures := v_total_failures + 1;
      RAISE NOTICE 'FAIL [unexpected Storage policy] storage.objects.% is not allowlisted by migrations 01-09.',
        v_item.policyname;
    END LOOP;
  ELSE
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [Storage relation] Required relation storage.objects is missing.';
  END IF;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [unexpected Storage policies] No additional storage.objects policies exist.';
  END IF;

  IF to_regclass('storage.buckets') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM storage.buckets WHERE id = 'issue-attachments'
    ) INTO v_bucket_found;
    IF NOT v_bucket_found THEN
      v_total_failures := v_total_failures + 1;
      RAISE NOTICE 'FAIL [Storage bucket] Required bucket issue-attachments is missing.';
    ELSE
      SELECT name, public, file_size_limit, allowed_mime_types
      INTO v_bucket_name, v_bucket_public, v_bucket_size, v_bucket_mimes
      FROM storage.buckets
      WHERE id = 'issue-attachments';

      SELECT array_agg(mime ORDER BY mime)
      INTO v_actual_mimes
      FROM unnest(v_bucket_mimes) AS mime;

      IF v_bucket_name IS DISTINCT FROM 'issue-attachments'
         OR v_bucket_public IS DISTINCT FROM FALSE
         OR v_bucket_size IS DISTINCT FROM 5242880
         OR v_actual_mimes IS DISTINCT FROM ARRAY['image/jpeg','image/png','image/webp']::TEXT[] THEN
        v_total_failures := v_total_failures + 1;
        RAISE NOTICE 'FAIL [Storage bucket] expected name issue-attachments, private, 5242880 bytes, MIME types {image/jpeg,image/png,image/webp}; found name %, public %, size %, MIME types %.',
          v_bucket_name, v_bucket_public, v_bucket_size, v_bucket_mimes;
      ELSE
        RAISE NOTICE 'PASS [Storage bucket] Private bucket, 5242880-byte limit, and expected MIME restrictions match.';
      END IF;
    END IF;
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    SELECT e.type_name
    FROM (VALUES
      ('anon'),('authenticated'),('service_role'),('postgres')
    ) AS e(type_name)
    WHERE NOT EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname = e.type_name)
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [required role] Database role % is missing.', v_item.type_name;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [required roles] anon, authenticated, service_role, and postgres exist.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    WITH expected(function_name, argument_types, result_type, security_definer, owner_name, search_path) AS (
      VALUES
        ('is_trusted_service_context','','boolean',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('is_current_user_active_verified','','boolean',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('is_admin','','boolean',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('generate_ticket_number','','trigger',TRUE,'postgres',ARRAY['search_path=public, pg_catalog']::text[]),
        ('handle_new_user','','trigger',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('protect_profile_insert_security','','trigger',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('protect_profile_security','','trigger',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('is_valid_issue_transition','issue_status, issue_status','boolean',FALSE,'postgres',ARRAY['search_path=public']::text[]),
        ('assert_issue_attachment_paths','uuid, text[], integer','void',TRUE,'postgres',ARRAY['search_path=public, storage, pg_catalog']::text[]),
        ('protect_issue_insert_integrity','','trigger',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('protect_issue_integrity','','trigger',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('log_issue_lifecycle_update','','trigger',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('prevent_audit_tampering','','trigger',FALSE,'postgres',ARRAY['search_path=public, pg_catalog']::text[]),
        ('add_issue_note','uuid, text, boolean','issue_updates',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('protect_notification_integrity','','trigger',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('archive_issue_before_delete','','trigger',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('log_profile_security_change','','trigger',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('consume_api_rate_limit','text','boolean',TRUE,'postgres',ARRAY['search_path=public, auth, pg_catalog']::text[]),
        ('cleanup_campusfix_retention','integer, integer','TABLE(rate_limit_rows_deleted bigint, archive_rows_deleted bigint)',TRUE,'postgres',ARRAY['search_path=public, pg_catalog']::text[])
    )
    SELECT e.function_name, e.argument_types, e.result_type,
           e.security_definer, e.owner_name, e.search_path,
           p.oid AS function_oid,
           oidvectortypes(p.proargtypes) AS actual_arguments,
           pg_get_function_result(p.oid) AS actual_result,
           p.prosecdef AS actual_security_definer,
           pg_get_userbyid(p.proowner) AS actual_owner,
           p.proconfig AS actual_search_path
    FROM expected e
    LEFT JOIN pg_proc p
      ON p.proname = e.function_name
     AND p.pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
     AND oidvectortypes(p.proargtypes) = e.argument_types
    WHERE p.oid IS NULL
       OR pg_get_function_result(p.oid) IS DISTINCT FROM e.result_type
       OR p.prosecdef IS DISTINCT FROM e.security_definer
       OR pg_get_userbyid(p.proowner) IS DISTINCT FROM e.owner_name
       OR p.proconfig IS DISTINCT FROM e.search_path
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    IF v_item.function_oid IS NULL THEN
      RAISE NOTICE 'FAIL [function signature] Missing public.%(%) with expected result %; a same-name function with another signature does not satisfy this check.',
        v_item.function_name, v_item.argument_types, v_item.result_type;
    ELSE
      RAISE NOTICE 'FAIL [function security] public.%(%) expected result %, SECURITY DEFINER %, owner %, fixed setting %; found result %, SECURITY DEFINER %, owner %, setting %.',
        v_item.function_name, v_item.argument_types, v_item.result_type,
        v_item.security_definer, v_item.owner_name, v_item.search_path,
        v_item.actual_result, v_item.actual_security_definer, v_item.actual_owner, v_item.actual_search_path;
    END IF;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [critical functions] All 19 signatures, results, owners, SECURITY DEFINER flags, and fixed search_paths match.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    WITH expected(function_name, argument_types) AS (
      VALUES
        ('is_trusted_service_context',''),
        ('is_current_user_active_verified',''),
        ('is_admin',''),
        ('generate_ticket_number',''),
        ('handle_new_user',''),
        ('protect_profile_insert_security',''),
        ('protect_profile_security',''),
        ('is_valid_issue_transition','issue_status, issue_status'),
        ('assert_issue_attachment_paths','uuid, text[], integer'),
        ('protect_issue_insert_integrity',''),
        ('protect_issue_integrity',''),
        ('log_issue_lifecycle_update',''),
        ('prevent_audit_tampering',''),
        ('add_issue_note','uuid, text, boolean'),
        ('protect_notification_integrity',''),
        ('archive_issue_before_delete',''),
        ('log_profile_security_change',''),
        ('consume_api_rate_limit','text'),
        ('cleanup_campusfix_retention','integer, integer')
    )
    SELECT p.proname AS function_name, oidvectortypes(p.proargtypes) AS argument_types
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
    WHERE p.proname IN (SELECT function_name FROM expected)
      AND NOT EXISTS (
        SELECT 1
        FROM expected e
        WHERE e.function_name = p.proname
          AND e.argument_types = oidvectortypes(p.proargtypes)
      )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [unexpected function overload] public.%(%) is not one of the 19 migration-defined signatures.',
      v_item.function_name, v_item.argument_types;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [unexpected function overloads] No extra overloads exist for the 19 critical functions.';
  END IF;

  -- has_function_privilege evaluates effective ACLs, including inherited role
  -- membership. The local Supabase postgres/public default function ACL grants
  -- EXECUTE to service_role; this is platform bootstrap state, not a migration
  -- GRANT. Migrations 07-09 revoke PUBLIC/anon/authenticated as required and
  -- preserve that service_role access. A NULL proacl is expanded to PostgreSQL's
  -- built-in default ACL; custom defaults are materialized in the function ACL.
  v_group_failures := 0;
  FOR v_item IN
    SELECT p.proname AS function_name, oidvectortypes(p.proargtypes) AS argument_types,
           principals.principal_name,
           CASE
             WHEN principals.principal_name = 'PUBLIC' THEN EXISTS (
               SELECT 1
               FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl
               WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
             )
             ELSE has_function_privilege(r.oid, p.oid, 'EXECUTE')
           END AS actual_execute,
           CASE
             WHEN principals.principal_name = 'service_role'
               AND p.proname IN (
                 'is_trusted_service_context',
                 'is_current_user_active_verified',
                 'is_admin',
                 'add_issue_note',
                 'consume_api_rate_limit',
                 'cleanup_campusfix_retention'
               ) THEN TRUE
             WHEN principals.principal_name = 'authenticated'
               AND p.proname IN (
                 'is_current_user_active_verified','is_admin',
                 'add_issue_note','consume_api_rate_limit'
               ) THEN TRUE
             ELSE FALSE
           END AS expected_execute
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
    CROSS JOIN (VALUES ('PUBLIC'),('anon'),('authenticated'),('service_role')) AS principals(principal_name)
    LEFT JOIN pg_roles r ON r.rolname = principals.principal_name
    WHERE p.proname IN (
      'is_trusted_service_context','is_current_user_active_verified','is_admin',
      'generate_ticket_number','handle_new_user','protect_profile_insert_security',
      'protect_profile_security','is_valid_issue_transition','assert_issue_attachment_paths',
      'protect_issue_insert_integrity','protect_issue_integrity','log_issue_lifecycle_update',
      'prevent_audit_tampering','add_issue_note','protect_notification_integrity',
      'archive_issue_before_delete','log_profile_security_change',
      'consume_api_rate_limit','cleanup_campusfix_retention'
    )
  LOOP
    IF v_item.actual_execute IS DISTINCT FROM v_item.expected_execute THEN
      v_group_failures := v_group_failures + 1;
      v_total_failures := v_total_failures + 1;
      RAISE NOTICE 'FAIL [function EXECUTE] public.%(%) principal % expected EXECUTE %, found %.',
        v_item.function_name, v_item.argument_types, v_item.principal_name,
        v_item.expected_execute, v_item.actual_execute;
    END IF;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [function EXECUTE] PUBLIC and anon are denied; authenticated has only approved RPC access; service_role has expected effective access.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    SELECT p.proname AS function_name, oidvectortypes(p.proargtypes) AS argument_types,
           pg_get_userbyid(p.proowner) AS owner_name,
           r.rolname AS unexpected_grantee,
           acl.is_grantable
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
    CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl
    LEFT JOIN pg_roles r ON r.oid = acl.grantee
    WHERE p.proname IN (
      'is_trusted_service_context','is_current_user_active_verified','is_admin',
      'generate_ticket_number','handle_new_user','protect_profile_insert_security',
      'protect_profile_security','is_valid_issue_transition','assert_issue_attachment_paths',
      'protect_issue_insert_integrity','protect_issue_integrity','log_issue_lifecycle_update',
      'prevent_audit_tampering','add_issue_note','protect_notification_integrity',
      'archive_issue_before_delete','log_profile_security_change',
      'consume_api_rate_limit','cleanup_campusfix_retention'
    )
      AND acl.privilege_type = 'EXECUTE'
      AND (
        (acl.grantee <> p.proowner AND acl.grantee <> 0 AND r.rolname NOT IN (
          'anon','authenticated','service_role'
        ))
        OR acl.is_grantable
      )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [unexpected function privilege] public.%(%) has unexpected/grantable EXECUTE for role %.',
      v_item.function_name, v_item.argument_types,
      COALESCE(v_item.unexpected_grantee,'<unknown>');
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [unexpected function privileges] No unexpected grantees or EXECUTE grant options exist.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    SELECT c.relname AS table_name, r.rolname AS role_name,
           has_table_privilege(r.oid,c.oid,'SELECT') AS can_select,
           has_table_privilege(r.oid,c.oid,'INSERT') AS can_insert,
           has_table_privilege(r.oid,c.oid,'UPDATE') AS can_update,
           has_table_privilege(r.oid,c.oid,'DELETE') AS can_delete
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    CROSS JOIN pg_roles r
    WHERE c.relname IN ('retained_issue_archives','profile_security_audit','api_rate_limits')
      AND r.rolname IN ('anon','authenticated')
      AND (
        has_table_privilege(r.oid,c.oid,'SELECT')
        OR has_table_privilege(r.oid,c.oid,'INSERT')
        OR has_table_privilege(r.oid,c.oid,'UPDATE')
        OR has_table_privilege(r.oid,c.oid,'DELETE')
      )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [restricted table grants] role % has access to public.% (SELECT %, INSERT %, UPDATE %, DELETE %).',
      v_item.role_name, v_item.table_name, v_item.can_select, v_item.can_insert,
      v_item.can_update, v_item.can_delete;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [restricted table grants] anon and authenticated have no direct/effective DML privileges on archive, security-audit, or rate-limit tables.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    SELECT e.trigger_name, e.table_schema, e.table_name, e.trigger_type,
           e.function_schema, e.function_name,
           EXISTS (
             SELECT 1
             FROM pg_trigger t
             JOIN pg_class c ON c.oid = t.tgrelid
             JOIN pg_namespace n ON n.oid = c.relnamespace
             JOIN pg_proc p ON p.oid = t.tgfoid
             JOIN pg_namespace pn ON pn.oid = p.pronamespace
             WHERE NOT t.tgisinternal
               AND t.tgname = e.trigger_name
               AND n.nspname = e.table_schema
               AND c.relname = e.table_name
               AND t.tgtype = e.trigger_type
               AND t.tgenabled = 'O'
               AND pn.nspname = e.function_schema
               AND p.proname = e.function_name
           ) AS correctly_associated,
           (
             SELECT string_agg(format('%I.%I type=%s function=%I.%I enabled=%s',
               n.nspname,c.relname,t.tgtype,pn.nspname,p.proname,t.tgenabled), '; ')
             FROM pg_trigger t
             JOIN pg_class c ON c.oid = t.tgrelid
             JOIN pg_namespace n ON n.oid = c.relnamespace
             JOIN pg_proc p ON p.oid = t.tgfoid
             JOIN pg_namespace pn ON pn.oid = p.pronamespace
             WHERE NOT t.tgisinternal AND t.tgname = e.trigger_name
           ) AS actual_associations
    FROM (VALUES
      ('on_auth_user_created','auth','users',5,'public','handle_new_user'),
      ('tr_generate_ticket_number','public','issues',7,'public','generate_ticket_number'),
      ('tr_protect_profile_insert_security','public','profiles',7,'public','protect_profile_insert_security'),
      ('tr_protect_profile_security','public','profiles',19,'public','protect_profile_security'),
      ('tr_protect_issue_insert_integrity','public','issues',7,'public','protect_issue_insert_integrity'),
      ('tr_protect_issue_integrity','public','issues',19,'public','protect_issue_integrity'),
      ('tr_log_issue_lifecycle','public','issues',21,'public','log_issue_lifecycle_update'),
      ('tr_prevent_audit_tampering','public','issue_updates',27,'public','prevent_audit_tampering'),
      ('tr_protect_notification_integrity','public','notifications',19,'public','protect_notification_integrity'),
      ('tr_archive_issue_before_delete','public','issues',11,'public','archive_issue_before_delete'),
      ('tr_log_profile_security_change','public','profiles',17,'public','log_profile_security_change')
    ) AS e(trigger_name,table_schema,table_name,trigger_type,function_schema,function_name)
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_proc p ON p.oid = t.tgfoid
      JOIN pg_namespace pn ON pn.oid = p.pronamespace
      WHERE NOT t.tgisinternal
        AND t.tgname = e.trigger_name
        AND n.nspname = e.table_schema
        AND c.relname = e.table_name
        AND t.tgtype = e.trigger_type
        AND t.tgenabled = 'O'
        AND pn.nspname = e.function_schema
        AND p.proname = e.function_name
    )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [trigger association] % expected on %.% type % using %.%; actual: %.',
      v_item.trigger_name, v_item.table_schema, v_item.table_name, v_item.trigger_type,
      v_item.function_schema, v_item.function_name,
      COALESCE(v_item.actual_associations,'missing');
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [triggers] All 11 required triggers have the expected table, timing/events, function, and enabled state.';
  END IF;

  v_group_failures := 0;
  FOR v_item IN
    SELECT t.tgname AS trigger_name, n.nspname AS actual_schema,
           c.relname AS actual_table, t.tgtype AS actual_type,
           pn.nspname AS actual_function_schema, p.proname AS actual_function
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_proc p ON p.oid = t.tgfoid
    JOIN pg_namespace pn ON pn.oid = p.pronamespace
    JOIN (VALUES
      ('on_auth_user_created','auth','users',5,'public','handle_new_user'),
      ('tr_generate_ticket_number','public','issues',7,'public','generate_ticket_number'),
      ('tr_protect_profile_insert_security','public','profiles',7,'public','protect_profile_insert_security'),
      ('tr_protect_profile_security','public','profiles',19,'public','protect_profile_security'),
      ('tr_protect_issue_insert_integrity','public','issues',7,'public','protect_issue_insert_integrity'),
      ('tr_protect_issue_integrity','public','issues',19,'public','protect_issue_integrity'),
      ('tr_log_issue_lifecycle','public','issues',21,'public','log_issue_lifecycle_update'),
      ('tr_prevent_audit_tampering','public','issue_updates',27,'public','prevent_audit_tampering'),
      ('tr_protect_notification_integrity','public','notifications',19,'public','protect_notification_integrity'),
      ('tr_archive_issue_before_delete','public','issues',11,'public','archive_issue_before_delete'),
      ('tr_log_profile_security_change','public','profiles',17,'public','log_profile_security_change')
    ) AS e(trigger_name,table_schema,table_name,trigger_type,function_schema,function_name)
      ON e.trigger_name = t.tgname
    WHERE NOT t.tgisinternal
      AND (
        n.nspname IS DISTINCT FROM e.table_schema
        OR c.relname IS DISTINCT FROM e.table_name
        OR t.tgtype IS DISTINCT FROM e.trigger_type
        OR t.tgenabled IS DISTINCT FROM 'O'
        OR pn.nspname IS DISTINCT FROM e.function_schema
        OR p.proname IS DISTINCT FROM e.function_name
      )
  LOOP
    v_group_failures := v_group_failures + 1;
    v_total_failures := v_total_failures + 1;
    RAISE NOTICE 'FAIL [misassociated trigger] % exists on %.% type % using %.%; this is not its required association.',
      v_item.trigger_name, v_item.actual_schema, v_item.actual_table, v_item.actual_type,
      v_item.actual_function_schema, v_item.actual_function;
  END LOOP;
  IF v_group_failures = 0 THEN
    RAISE NOTICE 'PASS [trigger associations] No matching required trigger names exist on incorrect tables/functions or with incorrect event settings.';
  END IF;

  IF v_total_failures = 0 THEN
    RAISE NOTICE 'PASS: CampusFix migrations 01-09 verification completed with zero failed assertions.';
  ELSE
    RAISE EXCEPTION 'FAIL: CampusFix migrations 01-09 verification found % failed assertion(s). Review FAIL notices above.',
      v_total_failures;
  END IF;
END
$campusfix_verification$;
