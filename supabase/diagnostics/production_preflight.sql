-- CampusFix Production Database Pre-Flight Diagnostic Script
-- Path: supabase/diagnostics/production_preflight.sql
--
-- STRICTLY READ-ONLY:
--   Contains ONLY SELECT / CTE queries. Does NOT create, alter, drop, insert, update, or delete any objects.
--   Historical baseline diagnostic: it covers the earlier Migration 01-06 recovery state only.
--   It does not verify the full current Migration 01-09 state and is not sufficient to authorize production recovery.
--   For the current post-migration checks, see supabase/diagnostics/verify_campusfix_recovery.sql.
--
-- Returns a single consolidated result set with status values:
--   PASS     -> Expected baseline object exists cleanly (or no conflict detected)
--   MISSING  -> Expected earlier baseline object is absent; interpret in the historical Migration 01-06 scope only.
--   CONFLICT -> An existing/legacy object may conflict with the historical Migration 01-06 setup; inspect before action.

WITH
-- 1. EXPECTED ENUM DEFINITIONS (Migration 01 baseline + Migration 05 additions)
expected_enums (enum_name, expected_m01_labels) AS (
  VALUES
    ('user_role',           ARRAY['STUDENT','ADMIN']),
    ('issue_category',      ARRAY['ELECTRICAL','PLUMBING','NETWORK','CLASSROOM_EQUIPMENT','FURNITURE','SANITATION','WATER_SUPPLY','OTHER']),
    ('issue_priority',      ARRAY['LOW','MEDIUM','HIGH','URGENT']),
    ('issue_status',        ARRAY['REPORTED','ACKNOWLEDGED','ASSIGNED','IN_PROGRESS','RESOLVED','REJECTED','REOPENED']),
    ('update_type',         ARRAY['STATUS_CHANGE','ASSIGNMENT','NOTE','REOPEN','RESOLUTION']),
    ('group_status',        ARRAY['PROPOSED','CONFIRMED','DISMISSED']),
    ('notification_type',   ARRAY['STATUS_UPDATE','NEW_ASSIGNMENT','ISSUE_RESOLVED','REOPENED','SYSTEM'])
),
actual_enums AS (
  SELECT
    t.typname AS enum_name,
    array_agg(e.enumlabel::text ORDER BY e.enumsortorder) AS actual_labels
  FROM pg_type t
  JOIN pg_enum e ON t.oid = e.enumtypid
  JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typtype = 'e'
  GROUP BY t.typname
),
enum_checks AS (
  SELECT
    10 AS sort_group,
    '1. Enums (Migration 01)' AS check_category,
    'enum: public.' || ee.enum_name AS object_name,
    CASE
      WHEN ae.enum_name IS NULL THEN 'MISSING'
      WHEN ee.enum_name = 'issue_status' AND (ee.expected_m01_labels <@ ae.actual_labels) THEN 'PASS'
      WHEN ae.actual_labels = ee.expected_m01_labels THEN 'PASS'
      ELSE 'CONFLICT'
    END AS status,
    CASE
      WHEN ae.enum_name IS NULL THEN 'Enum missing from public schema.'
      WHEN ee.enum_name = 'issue_status' AND (ARRAY['UNDER_REVIEW','APPROVED'] <@ ae.actual_labels)
        THEN 'Present with Migration 05 values already added: ' || array_to_string(ae.actual_labels, ', ')
      WHEN ee.enum_name = 'issue_status' AND (ee.expected_m01_labels <@ ae.actual_labels)
        THEN 'Migration 01 baseline labels present (' || array_to_string(ae.actual_labels, ', ') || '). Migration 05 will add UNDER_REVIEW, APPROVED.'
      WHEN ae.actual_labels = ee.expected_m01_labels
        THEN 'Labels match Migration 01: ' || array_to_string(ae.actual_labels, ', ')
      ELSE 'Label mismatch! Actual=[' || array_to_string(ae.actual_labels, ', ') || '] vs Expected=[' || array_to_string(ee.expected_m01_labels, ', ') || ']'
    END AS details
  FROM expected_enums ee
  LEFT JOIN actual_enums ae ON ae.enum_name = ee.enum_name
),

-- 2. EXPECTED TABLES (8 Core Tables from Migration 01 + 2 Catalog Tables from Migration 05)
expected_tables (table_name, origin_migration, required_for_m01) AS (
  VALUES
    ('ticket_counters',      'Migration 01', TRUE),
    ('profiles',             'Migration 01', TRUE),
    ('issues',               'Migration 01', TRUE),
    ('assignments',          'Migration 01', TRUE),
    ('issue_updates',        'Migration 01', TRUE),
    ('issue_groups',         'Migration 01', TRUE),
    ('issue_group_members',  'Migration 01', TRUE),
    ('notifications',        'Migration 01', TRUE),
    ('categories',           'Migration 05', FALSE),
    ('campus_locations',     'Migration 05', FALSE)
),
actual_tables AS (
  SELECT
    c.relname AS table_name,
    c.relrowsecurity AS rls_enabled,
    c.reltuples::bigint AS approx_rows
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
),
table_checks AS (
  SELECT
    20 AS sort_group,
    '2. Tables (' || et.origin_migration || ')' AS check_category,
    'table: public.' || et.table_name AS object_name,
    CASE
      WHEN atb.table_name IS NOT NULL THEN 'PASS'
      ELSE 'MISSING'
    END AS status,
    CASE
      WHEN atb.table_name IS NOT NULL
        THEN 'Exists (approx_rows=' || GREATEST(atb.approx_rows, 0) || ', rls_enabled=' || atb.rls_enabled::text || ')'
      WHEN et.required_for_m01
        THEN 'CRITICAL: Core Migration 01 table is missing.'
      ELSE 'Expected MISSING before Migration 05 (will be created and seeded by 20261201000001).'
    END AS details
  FROM expected_tables et
  LEFT JOIN actual_tables atb ON atb.table_name = et.table_name
),

-- 3. EXPECTED INDEXES (13 Core Indexes from Migration 01 + 2 Catalog Indexes from Migration 05)
expected_indexes (index_name, table_name, origin_migration) AS (
  VALUES
    ('idx_profiles_role',             'profiles',            'Migration 01'),
    ('idx_profiles_email',            'profiles',            'Migration 01'),
    ('idx_issues_reporter_id',        'issues',              'Migration 01'),
    ('idx_issues_status',             'issues',              'Migration 01'),
    ('idx_issues_priority',           'issues',              'Migration 01'),
    ('idx_issues_category',           'issues',              'Migration 01'),
    ('idx_issues_building',           'issues',              'Migration 01'),
    ('idx_issues_created_at',         'issues',              'Migration 01'),
    ('idx_issues_ticket_number',      'issues',              'Migration 01'),
    ('idx_assignments_issue_id',      'assignments',         'Migration 01'),
    ('idx_updates_issue_id',          'issue_updates',       'Migration 01'),
    ('idx_group_members_group_id',    'issue_group_members', 'Migration 01'),
    ('idx_notifications_user_unread', 'notifications',       'Migration 01'),
    ('idx_categories_active',         'categories',          'Migration 05'),
    ('idx_locations_active',          'campus_locations',    'Migration 05')
),
index_checks AS (
  SELECT
    30 AS sort_group,
    '3. Indexes (' || ei.origin_migration || ')' AS check_category,
    'index: ' || ei.index_name || ' ON ' || ei.table_name AS object_name,
    CASE
      WHEN pi.indexname IS NOT NULL THEN 'PASS'
      ELSE 'MISSING'
    END AS status,
    CASE
      WHEN pi.indexname IS NOT NULL THEN 'Index present.'
      WHEN ei.origin_migration = 'Migration 01' THEN 'Missing Migration 01 index; safe to create via CREATE INDEX IF NOT EXISTS.'
      ELSE 'Expected MISSING before Migration 05.'
    END AS details
  FROM expected_indexes ei
  LEFT JOIN pg_indexes pi ON pi.schemaname = 'public' AND pi.indexname = ei.index_name
),

-- 4. REQUIRED COLUMNS & CONSTRAINTS CHECK
expected_columns (table_name, column_name, origin_migration) AS (
  VALUES
    ('ticket_counters',     'year',                    'Migration 01'),
    ('ticket_counters',     'current_val',             'Migration 01'),
    ('profiles',            'id',                      'Migration 01'),
    ('profiles',            'email',                   'Migration 01'),
    ('profiles',            'full_name',               'Migration 01'),
    ('profiles',            'role',                    'Migration 01'),
    ('profiles',            'is_active',               'Migration 05'),
    ('issues',              'id',                      'Migration 01'),
    ('issues',              'ticket_number',           'Migration 01'),
    ('issues',              'reporter_id',             'Migration 01'),
    ('issues',              'category',                'Migration 01'),
    ('issues',              'ai_suggested_category',   'Migration 01'),
    ('issues',              'ai_status',               'Migration 01'),
    ('issues',              'resolution_photo_urls',   'Migration 01'),
    ('assignments',         'assigned_by',             'Migration 01'),
    ('issue_updates',       'update_type',             'Migration 01'),
    ('issue_updates',       'is_internal',             'Migration 05'),
    ('issue_groups',        'primary_issue_id',        'Migration 01'),
    ('issue_group_members', 'group_id',                'Migration 01'),
    ('notifications',       'is_read',                 'Migration 01')
),
column_checks AS (
  SELECT
    40 AS sort_group,
    '4. Columns & Types (' || ec.origin_migration || ')' AS check_category,
    'column: ' || ec.table_name || '.' || ec.column_name AS object_name,
    CASE
      WHEN isc.column_name IS NOT NULL THEN 'PASS'
      ELSE 'MISSING'
    END AS status,
    CASE
      WHEN isc.column_name IS NOT NULL THEN 'Type=' || isc.udt_name || ' (nullable=' || isc.is_nullable || ')'
      WHEN ec.origin_migration = 'Migration 05' THEN 'Expected MISSING before Migration 05 (added by 20261201000001).'
      ELSE 'CRITICAL: Migration 01 column missing.'
    END AS details
  FROM expected_columns ec
  LEFT JOIN information_schema.columns isc
    ON isc.table_schema = 'public'
   AND isc.table_name = ec.table_name
   AND isc.column_name = ec.column_name
),
expected_constraints (table_name, contype_label, contype, detail_match) AS (
  VALUES
    ('profiles',            'PK',     'p', 'profiles_pkey'),
    ('profiles',            'FK',     'f', 'auth.users'),
    ('issues',              'PK',     'p', 'issues_pkey'),
    ('issues',              'UNIQUE', 'u', 'ticket_number'),
    ('issues',              'FK',     'f', 'reporter_id'),
    ('issue_group_members', 'UNIQUE', 'u', 'uq_group_issue'),
    ('notifications',       'FK',     'f', 'user_id')
),
actual_constraints AS (
  SELECT
    c.relname AS table_name,
    con.contype,
    con.conname,
    pg_get_constraintdef(con.oid) AS condef
  FROM pg_constraint con
  JOIN pg_class c ON c.oid = con.conrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
),
constraint_checks AS (
  SELECT
    45 AS sort_group,
    '4. Constraints (Migration 01)' AS check_category,
    'constraint: ' || exc.table_name || ' (' || exc.contype_label || ' ' || exc.detail_match || ')' AS object_name,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM actual_constraints ac
        WHERE ac.table_name = exc.table_name
          AND ac.contype = exc.contype
          AND (ac.conname ILIKE '%' || exc.detail_match || '%' OR ac.condef ILIKE '%' || exc.detail_match || '%')
      ) THEN 'PASS'
      ELSE 'MISSING'
    END AS status,
    COALESCE(
      (SELECT ac.conname || ': ' || ac.condef FROM actual_constraints ac
       WHERE ac.table_name = exc.table_name
         AND ac.contype = exc.contype
         AND (ac.conname ILIKE '%' || exc.detail_match || '%' OR ac.condef ILIKE '%' || exc.detail_match || '%')
       LIMIT 1),
      'Expected Migration 01 constraint not found.'
    ) AS details
  FROM expected_constraints exc
),

-- 5. EXPECTED FUNCTIONS & TRIGGERS (Migrations 02, 03, 06) + LEGACY CHECK
expected_functions (fn_name, origin_migration) AS (
  VALUES
    ('generate_ticket_number',          'Migration 02'),
    ('handle_new_user',                 'Migration 02 / 06'),
    ('protect_profile_security',        'Migration 02 / 05 / 06'),
    ('protect_issue_integrity',         'Migration 02 / 05 / 06'),
    ('log_issue_lifecycle_update',      'Migration 02 / 05'),
    ('prevent_audit_tampering',         'Migration 02'),
    ('is_admin',                        'Migration 03 / 06'),
    ('protect_profile_insert_security', 'Migration 06')
),
actual_functions AS (
  SELECT p.proname AS fn_name, p.prosecdef AS is_security_definer
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
),
function_checks AS (
  SELECT
    50 AS sort_group,
    '5. Functions (' || ef.origin_migration || ')' AS check_category,
    'function: public.' || ef.fn_name || '()' AS object_name,
    CASE WHEN af.fn_name IS NOT NULL THEN 'PASS' ELSE 'MISSING' END AS status,
    CASE
      WHEN af.fn_name IS NOT NULL THEN 'Exists (SECURITY DEFINER=' || af.is_security_definer::text || ')'
      ELSE 'Expected MISSING until ' || ef.origin_migration || ' is applied.'
    END AS details
  FROM expected_functions ef
  LEFT JOIN actual_functions af ON af.fn_name = ef.fn_name
),
legacy_function_checks AS (
  SELECT
    52 AS sort_group,
    '5. Legacy Functions Check' AS check_category,
    'legacy function: public.' || af.fn_name || '()' AS object_name,
    'CONFLICT' AS status,
    'Unexpected function from docs/DATABASE_DESIGN.md draft found outside migration scripts.' AS details
  FROM actual_functions af
  WHERE af.fn_name IN ('protect_profile_role', 'log_issue_status_transition')
),
expected_triggers (trg_name, schema_name, table_name, origin_migration) AS (
  VALUES
    ('tr_generate_ticket_number',       'public', 'issues',        'Migration 02'),
    ('on_auth_user_created',            'auth',   'users',         'Migration 02'),
    ('tr_protect_profile_security',     'public', 'profiles',      'Migration 02'),
    ('tr_protect_issue_integrity',      'public', 'issues',        'Migration 02'),
    ('tr_log_issue_lifecycle',          'public', 'issues',        'Migration 02'),
    ('tr_prevent_audit_tampering',      'public', 'issue_updates', 'Migration 02'),
    ('tr_protect_profile_insert_security','public','profiles',     'Migration 06')
),
actual_triggers AS (
  SELECT
    n.nspname AS schema_name,
    c.relname AS table_name,
    t.tgname AS trg_name
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE NOT t.tgisinternal
    AND n.nspname IN ('public', 'auth')
),
trigger_checks AS (
  SELECT
    55 AS sort_group,
    '5. Triggers (' || etg.origin_migration || ')' AS check_category,
    'trigger: ' || etg.trg_name || ' ON ' || etg.schema_name || '.' || etg.table_name AS object_name,
    CASE WHEN atg.trg_name IS NOT NULL THEN 'PASS' ELSE 'MISSING' END AS status,
    CASE
      WHEN atg.trg_name IS NOT NULL THEN 'Trigger active.'
      ELSE 'Expected MISSING until ' || etg.origin_migration || ' is applied.'
    END AS details
  FROM expected_triggers etg
  LEFT JOIN actual_triggers atg
    ON atg.trg_name = etg.trg_name
   AND atg.schema_name = etg.schema_name
   AND atg.table_name = etg.table_name
),
legacy_trigger_checks AS (
  SELECT
    57 AS sort_group,
    '5. Legacy Triggers Check' AS check_category,
    'legacy trigger: ' || atg.trg_name || ' ON ' || atg.schema_name || '.' || atg.table_name AS object_name,
    'CONFLICT' AS status,
    'Legacy draft trigger name detected (from docs/DATABASE_DESIGN.md); would cause duplicate trigger execution if left alongside Migration 02.' AS details
  FROM actual_triggers atg
  WHERE atg.trg_name IN ('tr_protect_profile_role', 'tr_log_issue_transition')
),

-- 6. RLS STATUS ON ALL RELEVANT TABLES
expected_rls_tables (table_name, origin_migration) AS (
  VALUES
    ('profiles',            'Migration 03'),
    ('issues',              'Migration 03'),
    ('assignments',         'Migration 03'),
    ('issue_updates',       'Migration 03'),
    ('issue_groups',        'Migration 03'),
    ('issue_group_members', 'Migration 03'),
    ('notifications',       'Migration 03'),
    ('categories',          'Migration 05'),
    ('campus_locations',    'Migration 05'),
    ('ticket_counters',     'Migration 06')
),
actual_storage_objects_rls AS (
  SELECT c.relrowsecurity AS rls_enabled
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'storage' AND c.relname = 'objects'
),
rls_checks AS (
  SELECT
    60 AS sort_group,
    '6. RLS Enabled (' || er.origin_migration || ')' AS check_category,
    'rls: public.' || er.table_name AS object_name,
    CASE
      WHEN atb.table_name IS NULL THEN 'MISSING'
      WHEN atb.rls_enabled THEN 'PASS'
      ELSE 'MISSING'
    END AS status,
    CASE
      WHEN atb.table_name IS NULL THEN 'Table not created yet (' || er.origin_migration || ').'
      WHEN atb.rls_enabled THEN 'RLS is ENABLED.'
      ELSE 'RLS is DISABLED — will be enabled by ' || er.origin_migration || '.'
    END AS details
  FROM expected_rls_tables er
  LEFT JOIN actual_tables atb ON atb.table_name = er.table_name
  UNION ALL
  SELECT
    61 AS sort_group,
    '6. RLS Enabled (Storage)' AS check_category,
    'rls: storage.objects' AS object_name,
    CASE WHEN COALESCE((SELECT rls_enabled FROM actual_storage_objects_rls), FALSE) THEN 'PASS' ELSE 'MISSING' END AS status,
    CASE WHEN COALESCE((SELECT rls_enabled FROM actual_storage_objects_rls), FALSE) THEN 'RLS is ENABLED on storage.objects.' ELSE 'RLS is DISABLED on storage.objects.' END AS details
),

-- 7. EXISTING RLS POLICIES & CONFLICTS WITH NON-IDEMPOTENT CREATE POLICY (Migrations 03 & 04)
expected_m03_m04_policies (schema_name, table_name, policy_name, origin_migration) AS (
  VALUES
    ('public',  'profiles',            'profiles_select_policy',         'Migration 03'),
    ('public',  'profiles',            'profiles_update_policy',         'Migration 03'),
    ('public',  'profiles',            'profiles_insert_policy',         'Migration 03 / 06'),
    ('public',  'issues',              'issues_select_policy',           'Migration 03'),
    ('public',  'issues',              'issues_insert_policy',           'Migration 03'),
    ('public',  'issues',              'issues_update_policy',           'Migration 03 / 05'),
    ('public',  'issues',              'issues_delete_policy',           'Migration 03'),
    ('public',  'assignments',         'assignments_select_policy',      'Migration 03'),
    ('public',  'assignments',         'assignments_admin_manage_policy','Migration 03'),
    ('public',  'issue_updates',       'updates_select_policy',          'Migration 03 / 05'),
    ('public',  'issue_updates',       'updates_insert_policy',          'Migration 03 / 05'),
    ('public',  'issue_groups',        'groups_admin_policy',            'Migration 03'),
    ('public',  'issue_group_members', 'group_members_admin_policy',     'Migration 03'),
    ('public',  'notifications',       'notifications_select_policy',    'Migration 03'),
    ('public',  'notifications',       'notifications_update_policy',    'Migration 03'),
    ('public',  'notifications',       'notifications_delete_policy',    'Migration 03'),
    ('public',  'notifications',       'notifications_insert_policy',    'Migration 03'),
    ('storage', 'objects',             'issue_attachments_insert',       'Migration 04'),
    ('storage', 'objects',             'issue_attachments_select',       'Migration 04'),
    ('storage', 'objects',             'issue_attachments_delete',       'Migration 04')
),
policy_conflict_checks AS (
  SELECT
    70 AS sort_group,
    '7. Policies (' || ep.origin_migration || ')' AS check_category,
    'policy: ' || ep.schema_name || '.' || ep.table_name || ' -> "' || ep.policy_name || '"' AS object_name,
    CASE
      WHEN pp.policyname IS NOT NULL AND ep.origin_migration IN ('Migration 03', 'Migration 04') THEN 'CONFLICT'
      WHEN pp.policyname IS NOT NULL THEN 'PASS'
      ELSE 'MISSING'
    END AS status,
    CASE
      WHEN pp.policyname IS NOT NULL AND ep.origin_migration IN ('Migration 03', 'Migration 04')
        THEN 'Already exists! Running ' || ep.origin_migration || ' verbatim will fail at CREATE POLICY "' || ep.policy_name || '" unless dropped or skipped.'
      WHEN pp.policyname IS NOT NULL
        THEN 'Policy exists (cmd=' || pp.cmd || ').'
      ELSE 'Not yet created (expected before ' || ep.origin_migration || ').'
    END AS details
  FROM expected_m03_m04_policies ep
  LEFT JOIN pg_policies pp
    ON pp.schemaname = ep.schema_name
   AND pp.tablename = ep.table_name
   AND pp.policyname = ep.policy_name
),
unexpected_or_legacy_policies AS (
  SELECT
    75 AS sort_group,
    '7. Legacy / Unexpected Policies' AS check_category,
    'existing policy: ' || pp.schemaname || '.' || pp.tablename || ' -> "' || pp.policyname || '"' AS object_name,
    'CONFLICT' AS status,
    'Legacy or unrecognized policy (cmd=' || pp.cmd || ', roles=' || array_to_string(pp.roles, ',') || '). Drop before applying Migrations 03-04 to avoid permissive RLS overlap.' AS details
  FROM pg_policies pp
  WHERE (
    (pp.schemaname = 'public' AND pp.tablename IN ('ticket_counters','profiles','issues','assignments','issue_updates','issue_groups','issue_group_members','notifications','categories','campus_locations'))
    OR (pp.schemaname = 'storage' AND pp.tablename = 'objects' AND (pp.policyname ILIKE '%issue%' OR pp.qual ILIKE '%issue-attachments%' OR pp.with_check ILIKE '%issue-attachments%'))
  )
  AND pp.policyname NOT IN (
    SELECT policy_name FROM expected_m03_m04_policies
    UNION ALL SELECT 'categories_select_policy'
    UNION ALL SELECT 'categories_admin_manage_policy'
    UNION ALL SELECT 'locations_select_policy'
    UNION ALL SELECT 'locations_admin_manage_policy'
  )
),

-- 8. STORAGE BUCKET INSPECTION (Migration 04)
storage_bucket_check AS (
  SELECT
    80 AS sort_group,
    '8. Storage Bucket (Migration 04)' AS check_category,
    'bucket: storage.buckets -> issue-attachments' AS object_name,
    CASE
      WHEN sb.id IS NULL THEN 'MISSING'
      WHEN sb.public IS TRUE THEN 'CONFLICT'
      WHEN sb.file_size_limit = 5242880
       AND sb.allowed_mime_types @> ARRAY['image/jpeg','image/png','image/webp']
        THEN 'PASS'
      ELSE 'CONFLICT'
    END AS status,
    CASE
      WHEN sb.id IS NULL
        THEN 'Bucket issue-attachments does not exist yet (created idempotently by Migration 04).'
      WHEN sb.public IS TRUE
        THEN 'CONFLICT: Bucket exists with public=TRUE! Migration 04 ON CONFLICT DO UPDATE will enforce public=FALSE.'
      ELSE 'Exists (public=' || sb.public::text || ', max_bytes=' || COALESCE(sb.file_size_limit::text, 'NULL') || ', mimes=' || COALESCE(array_to_string(sb.allowed_mime_types, ','), 'NULL') || ')'
    END AS details
  FROM (SELECT 1) dummy
  LEFT JOIN storage.buckets sb ON sb.id = 'issue-attachments'
),

-- 9. SEQUENCES & LEGACY SEQUENCE DETECTION
sequence_checks AS (
  SELECT
    90 AS sort_group,
    '9. Sequences Check' AS check_category,
    'sequence: public.' || c.relname AS object_name,
    CASE
      WHEN c.relname = 'ticket_number_seq' THEN 'CONFLICT'
      ELSE 'PASS'
    END AS status,
    CASE
      WHEN c.relname = 'ticket_number_seq'
        THEN 'Legacy sequence from docs/DATABASE_DESIGN.md found! CampusFix uses public.ticket_counters instead.'
      ELSE 'Sequence present in public schema.'
    END AS details
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'S'
),
no_sequences_notice AS (
  SELECT
    90 AS sort_group,
    '9. Sequences Check' AS check_category,
    'sequence: public (legacy ticket_number_seq check)' AS object_name,
    'PASS' AS status,
    'No unexpected or legacy sequences present in public schema.' AS details
  WHERE NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'S'
  )
),

-- 10. ADDITIONAL MIGRATION 02-06 CONFLICT PROBES (FK / Category Compatibility / Existing Constraints)
m05_fk_conflict_check AS (
  SELECT
    100 AS sort_group,
    '10. Migration 02-06 Readiness Probes' AS check_category,
    'probe: issues.category compatibility for Migration 05' AS object_name,
    CASE
      WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='issues' AND column_name='category')
        THEN 'PASS'
      ELSE 'MISSING'
    END AS status,
    'issues.category current udt=' || COALESCE(
      (SELECT udt_name FROM information_schema.columns WHERE table_schema='public' AND table_name='issues' AND column_name='category'),
      'MISSING'
    ) || '; approx_rows=' || COALESCE(
      (SELECT GREATEST(reltuples::bigint, 0)::text FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='issues'),
      '0'
    ) AS details
),
m05_constraint_probe AS (
  SELECT
    101 AS sort_group,
    '10. Migration 02-06 Readiness Probes' AS check_category,
    'probe: preexisting issues_category_fkey or uq_campus_location' AS object_name,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM pg_constraint con
        JOIN pg_namespace n ON n.oid = con.connamespace
        WHERE n.nspname = 'public' AND con.conname IN ('issues_category_fkey', 'uq_campus_location')
      ) THEN 'PASS'
      ELSE 'PASS'
    END AS status,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM pg_constraint con
        JOIN pg_namespace n ON n.oid = con.connamespace
        WHERE n.nspname = 'public' AND con.conname IN ('issues_category_fkey', 'uq_campus_location')
      ) THEN 'Migration 05 constraints already exist (Migration 05 handles via IF NOT EXISTS).'
      ELSE 'No conflicting Migration 05 constraints exist.'
    END AS details
),

all_results AS (
  SELECT * FROM enum_checks
  UNION ALL SELECT * FROM table_checks
  UNION ALL SELECT * FROM index_checks
  UNION ALL SELECT * FROM column_checks
  UNION ALL SELECT * FROM constraint_checks
  UNION ALL SELECT * FROM function_checks
  UNION ALL SELECT * FROM legacy_function_checks
  UNION ALL SELECT * FROM trigger_checks
  UNION ALL SELECT * FROM legacy_trigger_checks
  UNION ALL SELECT * FROM rls_checks
  UNION ALL SELECT * FROM policy_conflict_checks
  UNION ALL SELECT * FROM unexpected_or_legacy_policies
  UNION ALL SELECT * FROM storage_bucket_check
  UNION ALL SELECT * FROM sequence_checks
  UNION ALL SELECT * FROM no_sequences_notice
  UNION ALL SELECT * FROM m05_fk_conflict_check
  UNION ALL SELECT * FROM m05_constraint_probe
)
SELECT
  check_category,
  object_name,
  status,
  details
FROM all_results
ORDER BY sort_group, check_category, object_name;
