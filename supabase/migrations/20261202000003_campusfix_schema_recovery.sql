-- CampusFix additive schema recovery
-- Rebuilds the confirmed partially initialized schema; it does not replay migrations 01-08.

-- 1. VERIFY THE CONFIRMED BASELINE
DO $$
DECLARE
  missing_table TEXT;
  missing_column TEXT;
BEGIN
  FOREACH missing_table IN ARRAY ARRAY[
    'ticket_counters','profiles','issues','assignments','issue_updates',
    'issue_groups','issue_group_members','notifications'
  ] LOOP
    IF to_regclass('public.' || missing_table) IS NULL THEN
      RAISE EXCEPTION 'CampusFix recovery aborted: required table public.% is missing.', missing_table;
    END IF;
  END LOOP;

  FOREACH missing_column IN ARRAY ARRAY[
    'profiles.id','profiles.email','profiles.full_name','profiles.role',
    'issues.id','issues.ticket_number','issues.reporter_id','issues.title',
    'issues.description','issues.category','issues.priority','issues.status',
    'issues.building','issues.floor','issues.room_or_area','issues.photo_urls',
    'issues.resolution_photo_urls','issues.resolution_notes','issues.resolved_at',
    'issues.reopened_at','issues.reopened_reason','issues.created_at','issues.updated_at',
    'issue_updates.id','issue_updates.issue_id','issue_updates.author_id',
    'issue_updates.previous_status','issue_updates.new_status','issue_updates.update_type',
    'issue_updates.comment','issue_updates.created_at',
    'notifications.id','notifications.user_id','notifications.issue_id',
    'notifications.title','notifications.message','notifications.type',
    'notifications.is_read','notifications.read_at','notifications.created_at'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = split_part(missing_column, '.', 1)
        AND column_name = split_part(missing_column, '.', 2)
    ) THEN
      RAISE EXCEPTION 'CampusFix recovery aborted: required column public.% is missing.', missing_column;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'issue_status'
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: public.issue_status is missing.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'user_role'
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: public.user_role is missing.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'user_role'
      AND e.enumlabel NOT IN ('STUDENT', 'ADMIN')
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: public.user_role contains an unsupported third role.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'user_role'
      AND e.enumlabel = 'STUDENT'
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: public.user_role.STUDENT is missing.';
  END IF;
END $$;

-- Add lifecycle and role labels without removing existing enum labels.
ALTER TYPE public.issue_status ADD VALUE IF NOT EXISTS 'UNDER_REVIEW';
ALTER TYPE public.issue_status ADD VALUE IF NOT EXISTS 'APPROVED';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'ADMIN';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (
      VALUES
        ('issue_status','REPORTED'),('issue_status','ACKNOWLEDGED'),
        ('issue_status','ASSIGNED'),('issue_status','IN_PROGRESS'),
        ('issue_status','RESOLVED'),('issue_status','REJECTED'),
        ('issue_status','REOPENED'),('issue_status','UNDER_REVIEW'),
        ('issue_status','APPROVED'),
        ('issue_priority','LOW'),('issue_priority','MEDIUM'),
        ('issue_priority','HIGH'),('issue_priority','URGENT'),
        ('notification_type','STATUS_UPDATE'),('notification_type','NEW_ASSIGNMENT'),
        ('notification_type','ISSUE_RESOLVED'),('notification_type','REOPENED'),
        ('notification_type','SYSTEM'),('update_type','STATUS_CHANGE'),
        ('update_type','ASSIGNMENT'),('update_type','NOTE'),
        ('update_type','REOPEN'),('update_type','RESOLUTION'),
        ('group_status','PROPOSED'),('group_status','CONFIRMED'),
        ('group_status','DISMISSED'),('issue_category','ELECTRICAL'),
        ('issue_category','PLUMBING'),('issue_category','NETWORK'),
        ('issue_category','CLASSROOM_EQUIPMENT'),('issue_category','FURNITURE'),
        ('issue_category','SANITATION'),('issue_category','WATER_SUPPLY'),
        ('issue_category','OTHER')
    ) AS required(type_name, label)
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_enum e
      JOIN pg_type t ON t.oid = e.enumtypid
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
        AND t.typname = required.type_name
        AND e.enumlabel = required.label
    )
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: one or more required enum labels are missing.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'user_role'
      AND e.enumlabel NOT IN ('STUDENT', 'ADMIN')
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: public.user_role contains an unsupported third role.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'user_role'
      AND e.enumlabel = 'ADMIN'
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: public.user_role.ADMIN was not restored.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'issue_status'
      AND e.enumlabel = 'UNDER_REVIEW'
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'issue_status'
      AND e.enumlabel = 'APPROVED'
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: required issue lifecycle enum labels are missing.';
  END IF;
END $$;

-- PostgreSQL requires enum additions to commit before the new labels are used
-- in casts or function bodies. The statements above run before this transaction
-- and are therefore committed by autocommit or the migration runner.
BEGIN;

-- 2. ADD THE ACCOUNT AND AUDIT COLUMNS
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.issue_updates
  ADD COLUMN IF NOT EXISTS is_internal BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.issue_updates
  ADD COLUMN IF NOT EXISTS actor_context TEXT DEFAULT 'USER';

ALTER TABLE public.issue_updates
  ALTER COLUMN actor_context SET DEFAULT 'USER';

UPDATE public.issue_updates
SET actor_context = 'USER'
WHERE actor_context IS NULL;

ALTER TABLE public.issue_updates
  ALTER COLUMN actor_context SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'issue_updates_actor_context_check'
      AND conrelid = 'public.issue_updates'::regclass
  ) THEN
    ALTER TABLE public.issue_updates
      ADD CONSTRAINT issue_updates_actor_context_check
      CHECK (actor_context IN ('USER', 'SYSTEM_SERVICE'));
  END IF;
END $$;

-- author_id becomes nullable only after confirming UUID type and profile FK compatibility.
DO $$
DECLARE
  v_data_type TEXT;
  v_author_fk_exists BOOLEAN;
BEGIN
  SELECT c.data_type INTO v_data_type
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'issue_updates'
    AND c.column_name = 'author_id';

  IF v_data_type IS DISTINCT FROM 'uuid' THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: issue_updates.author_id must be UUID-compatible.';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM pg_constraint con
    JOIN pg_attribute a
      ON a.attrelid = con.conrelid
     AND a.attname = 'author_id'
     AND a.attnum = ANY(con.conkey)
    WHERE con.conrelid = 'public.issue_updates'::regclass
      AND con.contype = 'f'
      AND con.confrelid = 'public.profiles'::regclass
  ) INTO v_author_fk_exists;

  IF NOT v_author_fk_exists THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: issue_updates.author_id profile FK is missing.';
  END IF;

  ALTER TABLE public.issue_updates ALTER COLUMN author_id DROP NOT NULL;
END $$;

-- 3. CREATE AND SEED THE ADMIN-CONTROLLED CATALOGS
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_]{2,50}$'),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2 AND char_length(name) <= 80),
  description TEXT,
  default_department TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.campus_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone TEXT NOT NULL CHECK (char_length(trim(zone)) >= 2),
  building TEXT NOT NULL CHECK (char_length(trim(building)) >= 2),
  floor TEXT NOT NULL CHECK (char_length(trim(floor)) >= 1),
  room_or_area TEXT NOT NULL CHECK (char_length(trim(room_or_area)) >= 1),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT uq_campus_location UNIQUE (building, floor, room_or_area)
);

-- Existing catalog tables are only usable if every required application column exists.
DO $$
DECLARE
  v_required TEXT[];
  v_columns TEXT[][] := ARRAY[
    ARRAY['categories','id'],ARRAY['categories','code'],ARRAY['categories','name'],
    ARRAY['categories','description'],ARRAY['categories','default_department'],
    ARRAY['categories','is_active'],ARRAY['categories','sort_order'],
    ARRAY['categories','created_by'],ARRAY['categories','created_at'],
    ARRAY['categories','updated_at'],
    ARRAY['campus_locations','id'],ARRAY['campus_locations','zone'],
    ARRAY['campus_locations','building'],ARRAY['campus_locations','floor'],
    ARRAY['campus_locations','room_or_area'],ARRAY['campus_locations','is_active'],
    ARRAY['campus_locations','created_by'],ARRAY['campus_locations','created_at'],
    ARRAY['campus_locations','updated_at']
  ];
BEGIN
  FOREACH v_required SLICE 1 IN ARRAY v_columns
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.columns c
      WHERE c.table_schema = 'public'
        AND c.table_name = v_required[1]
        AND c.column_name = v_required[2]
    ) THEN
      RAISE EXCEPTION 'CampusFix recovery aborted: required column public.%.% is missing or incompatible.',
        v_required[1], v_required[2];
    END IF;
  END LOOP;
END $$;

INSERT INTO public.categories (code, name, description, default_department, sort_order)
VALUES
  ('ELECTRICAL', 'Electrical', 'Power outages, flickering lights, exposed wiring, faulty breakers, switchboards.', 'Electrical Maintenance', 1),
  ('PLUMBING', 'Plumbing', 'Leaking pipes, clogged drains, toilet malfunctions, dripping faucets, sewage issues.', 'Plumbing & Sanitary Works', 2),
  ('NETWORK', 'Network & Connectivity', 'Wi-Fi dead zones, dropped Ethernet ports, router faults, campus network latency.', 'Campus IT & Networking', 3),
  ('CLASSROOM_EQUIPMENT', 'Classroom Equipment', 'Broken projectors, smart podium failures, AV/microphone defects, screens.', 'Audio-Visual & Classroom Tech', 4),
  ('FURNITURE', 'Furniture & Fixtures', 'Broken desks, chairs, detached whiteboards, door hinges, window blinds.', 'Carpentry & Fixtures', 5),
  ('SANITATION', 'Sanitation & Waste', 'Overflowing bins, uncleaned restrooms, pest sightings, bio/waste hazards.', 'Campus Housekeeping & Sanitation', 6),
  ('WATER_SUPPLY', 'Water Supply', 'Water outages, low pressure, broken dispensers, water quality concerns.', 'Water & Utilities Unit', 7),
  ('OTHER', 'Other Infrastructure', 'Structural damage, ceiling cracks, pathway hazards, locks/keys, general repairs.', 'General Facilities Maintenance', 8)
ON CONFLICT (code) DO NOTHING;

-- Location catalog intentionally starts empty: no real campus room assignments are invented here.

-- Verify existing category values before changing issue category storage.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.issues i
    LEFT JOIN public.categories c ON c.code = i.category::TEXT
    WHERE c.code IS NULL
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: issues contain category values not found in the category catalog.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.issues i
    LEFT JOIN public.categories c ON c.code = i.ai_suggested_category::TEXT
    WHERE i.ai_suggested_category IS NOT NULL AND c.code IS NULL
  ) THEN
    RAISE EXCEPTION 'CampusFix recovery aborted: issues contain AI category values not found in the category catalog.';
  END IF;
END $$;

ALTER TABLE public.issues
  ALTER COLUMN category TYPE TEXT USING category::TEXT,
  ALTER COLUMN ai_suggested_category TYPE TEXT USING ai_suggested_category::TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'issues_category_fkey'
      AND conrelid = 'public.issues'::regclass
  ) THEN
    ALTER TABLE public.issues
      ADD CONSTRAINT issues_category_fkey
      FOREIGN KEY (category) REFERENCES public.categories(code)
      ON UPDATE CASCADE
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'issues_ai_suggested_category_fkey'
      AND conrelid = 'public.issues'::regclass
  ) THEN
    ALTER TABLE public.issues
      ADD CONSTRAINT issues_ai_suggested_category_fkey
      FOREIGN KEY (ai_suggested_category) REFERENCES public.categories(code)
      ON UPDATE CASCADE
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_categories_active ON public.categories(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_locations_active ON public.campus_locations(is_active, zone, building, floor);

-- 4. TRUSTED CONTEXT AND ELIGIBILITY
CREATE OR REPLACE FUNCTION public.is_trusted_service_context()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_legacy_role TEXT := NULLIF(trim(current_setting('request.jwt.claim.role', true)), '');
  v_claims_raw TEXT := NULLIF(trim(current_setting('request.jwt.claims', true)), '');
  v_json_role TEXT;
BEGIN
  IF v_legacy_role IS NOT NULL
     AND v_legacy_role NOT IN ('anon', 'authenticated', 'service_role') THEN
    RETURN FALSE;
  END IF;

  IF v_claims_raw IS NOT NULL THEN
    BEGIN
      v_json_role := NULLIF(trim((v_claims_raw::jsonb ->> 'role')), '');
    EXCEPTION WHEN OTHERS THEN
      RETURN FALSE;
    END;
    IF v_json_role IS NULL OR v_json_role NOT IN ('anon', 'authenticated', 'service_role') THEN
      RETURN FALSE;
    END IF;
  END IF;

  IF v_legacy_role IS NOT NULL AND v_json_role IS NOT NULL
     AND v_legacy_role IS DISTINCT FROM v_json_role THEN
    RETURN FALSE;
  END IF;

  IF auth.uid() IS NULL
     AND COALESCE(v_legacy_role, v_json_role) = 'service_role' THEN
    RETURN TRUE;
  END IF;

  IF auth.uid() IS NULL AND v_legacy_role IS NULL AND v_claims_raw IS NULL THEN
    RETURN session_user IN ('postgres', 'supabase_admin')
      OR EXISTS (
        SELECT 1 FROM pg_catalog.pg_roles
        WHERE rolname = session_user AND rolsuper
      );
  END IF;

  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_current_user_active_verified()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN auth.users u ON u.id = p.id
      WHERE p.id = auth.uid()
        AND p.is_active IS TRUE
        AND u.email_confirmed_at IS NOT NULL
        AND u.deleted_at IS NULL
        AND (u.banned_until IS NULL OR u.banned_until <= clock_timestamp())
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
  SELECT public.is_current_user_active_verified()
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role = 'ADMIN'
        AND is_active IS TRUE
    );
$$;

-- 5. TICKET GENERATION AND SIGNUP
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_year INTEGER := EXTRACT(YEAR FROM (NOW() AT TIME ZONE 'UTC'))::INTEGER;
  v_sequence BIGINT;
BEGIN
  INSERT INTO public.ticket_counters (year, current_val)
  VALUES (v_year, 1)
  ON CONFLICT (year) DO UPDATE
  SET current_val = public.ticket_counters.current_val + 1
  RETURNING current_val INTO v_sequence;

  NEW.ticket_number := 'CF-' || v_year::TEXT || '-' || lpad(v_sequence::TEXT, 4, '0');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_generate_ticket_number ON public.issues;
CREATE TRIGGER tr_generate_ticket_number
BEFORE INSERT ON public.issues
FOR EACH ROW EXECUTE FUNCTION public.generate_ticket_number();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_full_name TEXT;
  v_student_id TEXT;
  v_phone TEXT;
  v_department TEXT;
BEGIN
  v_full_name := left(
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      split_part(COALESCE(NEW.email, NEW.id::TEXT || '@campusfix.local'), '@', 1)
    ),
    100
  );
  v_student_id := left(NULLIF(trim(NEW.raw_user_meta_data->>'student_id_number'), ''), 40);
  v_phone := left(NULLIF(trim(NEW.raw_user_meta_data->>'phone_number'), ''), 20);
  v_department := left(NULLIF(trim(NEW.raw_user_meta_data->>'department'), ''), 80);

  INSERT INTO public.profiles (
    id, email, full_name, role, student_id_number, phone_number, department, is_active
  ) VALUES (
    NEW.id, NEW.email, v_full_name, 'STUDENT', v_student_id, v_phone, v_department, TRUE
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      full_name = COALESCE(NULLIF(trim(EXCLUDED.full_name), ''), public.profiles.full_name),
      student_id_number = COALESCE(EXCLUDED.student_id_number, public.profiles.student_id_number),
      phone_number = COALESCE(EXCLUDED.phone_number, public.profiles.phone_number),
      department = COALESCE(EXCLUDED.department, public.profiles.department),
      updated_at = clock_timestamp();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. PROFILE INTEGRITY
CREATE OR REPLACE FUNCTION public.protect_profile_insert_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  caller_is_admin BOOLEAN;
BEGIN
  caller_is_admin := public.is_trusted_service_context()
    OR (auth.uid() IS NOT NULL AND public.is_admin());

  IF NOT caller_is_admin
     AND (NEW.role IS DISTINCT FROM 'STUDENT' OR NEW.is_active IS DISTINCT FROM TRUE) THEN
    RAISE EXCEPTION 'Privilege Escalation Blocked: Direct insertion of privileged or inactive profiles is forbidden.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_profile_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  caller_is_admin BOOLEAN;
BEGIN
  caller_is_admin := public.is_trusted_service_context()
    OR (auth.uid() IS NOT NULL AND public.is_admin());

  IF NEW.role IS DISTINCT FROM OLD.role AND NOT caller_is_admin THEN
    RAISE EXCEPTION 'Privilege Escalation Blocked: Unauthorized modification of user role.';
  END IF;

  IF NOT caller_is_admin THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Security Violation: Profile ID is immutable.';
    END IF;
    IF NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Security Violation: Email address must be updated through auth verification.';
    END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Security Violation: Account activation status can only be changed by administrators.';
    END IF;
    NEW.created_at := OLD.created_at;
  END IF;

  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_protect_profile_insert_security ON public.profiles;
CREATE TRIGGER tr_protect_profile_insert_security
BEFORE INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_insert_security();

DROP TRIGGER IF EXISTS tr_protect_profile_security ON public.profiles;
CREATE TRIGGER tr_protect_profile_security
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_security();

-- 7. ISSUE TRANSITION AND INTEGRITY
CREATE OR REPLACE FUNCTION public.is_valid_issue_transition(
  p_from public.issue_status,
  p_to public.issue_status
)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT p_from = p_to OR CASE p_from
    WHEN 'REPORTED' THEN p_to IN ('UNDER_REVIEW', 'APPROVED', 'ACKNOWLEDGED', 'ASSIGNED', 'REJECTED')
    WHEN 'UNDER_REVIEW' THEN p_to IN ('APPROVED', 'ACKNOWLEDGED', 'ASSIGNED', 'REJECTED')
    WHEN 'APPROVED' THEN p_to IN ('ASSIGNED', 'IN_PROGRESS', 'REJECTED')
    WHEN 'ACKNOWLEDGED' THEN p_to IN ('ASSIGNED', 'IN_PROGRESS', 'REJECTED')
    WHEN 'ASSIGNED' THEN p_to IN ('IN_PROGRESS', 'RESOLVED', 'REJECTED')
    WHEN 'IN_PROGRESS' THEN p_to IN ('ASSIGNED', 'RESOLVED', 'REJECTED')
    WHEN 'RESOLVED' THEN p_to = 'REOPENED'
    WHEN 'REOPENED' THEN p_to IN ('UNDER_REVIEW', 'APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED')
    WHEN 'REJECTED' THEN p_to = 'UNDER_REVIEW'
    ELSE FALSE
  END;
$$;

CREATE OR REPLACE FUNCTION public.assert_issue_attachment_paths(
  p_issue_id UUID,
  p_paths TEXT[],
  p_maximum INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, pg_catalog
AS $$
DECLARE
  v_path TEXT;
  v_pattern TEXT := '^issues/' || p_issue_id::TEXT || '/[A-Za-z0-9._-]+$';
BEGIN
  IF COALESCE(array_length(p_paths, 1), 0) > p_maximum THEN
    RAISE EXCEPTION 'Attachment limit exceeded (maximum %).', p_maximum USING ERRCODE = 'check_violation';
  END IF;

  FOREACH v_path IN ARRAY COALESCE(p_paths, '{}'::TEXT[]) LOOP
    IF v_path !~ v_pattern OR position('..' IN v_path) > 0 THEN
      RAISE EXCEPTION 'Invalid attachment path for issue %.', p_issue_id USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM storage.objects
      WHERE bucket_id = 'issue-attachments' AND name = v_path
    ) THEN
      RAISE EXCEPTION 'Attachment object does not exist for issue %.', p_issue_id USING ERRCODE = 'foreign_key_violation';
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_issue_insert_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  caller_is_admin BOOLEAN;
BEGIN
  caller_is_admin := public.is_trusted_service_context()
    OR (auth.uid() IS NOT NULL AND public.is_admin());

  IF NOT caller_is_admin THEN
    IF NOT public.is_current_user_active_verified()
       OR auth.uid() IS NULL
       OR NEW.reporter_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Unauthorized: Issues may only be submitted by an active, verified authenticated reporter.';
    END IF;

    IF NEW.status IS DISTINCT FROM 'REPORTED'
       OR NEW.assigned_department IS NOT NULL
       OR NEW.assigned_to_name IS NOT NULL
       OR NEW.resolution_notes IS NOT NULL
       OR COALESCE(array_length(NEW.resolution_photo_urls, 1), 0) > 0
       OR NEW.resolved_at IS NOT NULL
       OR NEW.reopened_at IS NOT NULL
       OR NEW.reopened_reason IS NOT NULL
       OR NEW.ai_suggested_category IS NOT NULL
       OR NEW.ai_suggested_priority IS NOT NULL
       OR NEW.ai_summary IS NOT NULL
       OR NEW.ai_suggested_department IS NOT NULL
       OR NEW.ai_status IS DISTINCT FROM 'PENDING'
       OR COALESCE(array_length(NEW.photo_urls, 1), 0) > 0 THEN
      RAISE EXCEPTION 'Tampering Blocked: Students cannot inject status, AI, assignment, resolution, or pre-attached photo fields.';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.categories
      WHERE code = NEW.category AND is_active IS TRUE
    ) THEN
      RAISE EXCEPTION 'Issue category must be active.' USING ERRCODE = 'foreign_key_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_issue_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  caller_is_admin BOOLEAN;
BEGIN
  caller_is_admin := public.is_trusted_service_context()
    OR (auth.uid() IS NOT NULL AND public.is_admin());

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT public.is_valid_issue_transition(OLD.status, NEW.status) THEN
      RAISE EXCEPTION 'Invalid issue lifecycle transition from % to %.', OLD.status, NEW.status
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'ASSIGNED'
       AND NULLIF(trim(COALESCE(NEW.assigned_department, '')), '') IS NULL
       AND NULLIF(trim(COALESCE(NEW.assigned_to_name, '')), '') IS NULL THEN
      RAISE EXCEPTION 'An assignment requires a department or named assignee.' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status IN ('RESOLVED', 'REJECTED')
       AND char_length(trim(COALESCE(NEW.resolution_notes, ''))) < 5 THEN
      RAISE EXCEPTION 'Resolution or rejection notes must contain at least 5 characters.' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'RESOLVED' THEN
      NEW.resolved_at := clock_timestamp();
    ELSIF NEW.resolved_at IS DISTINCT FROM OLD.resolved_at THEN
      RAISE EXCEPTION 'resolved_at is managed by the lifecycle trigger.' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'REOPENED' THEN
      IF char_length(trim(COALESCE(NEW.reopened_reason, ''))) < 5 THEN
        RAISE EXCEPTION 'A detailed justification (minimum 5 characters) is required to reopen a resolved report.';
      END IF;
      IF OLD.resolved_at IS NULL OR clock_timestamp() - OLD.resolved_at > INTERVAL '7 days' THEN
        RAISE EXCEPTION 'Reopen window expired: reports may only be reopened within 7 days of resolution.';
      END IF;
      NEW.reopened_at := clock_timestamp();
    ELSIF NEW.reopened_at IS DISTINCT FROM OLD.reopened_at THEN
      RAISE EXCEPTION 'reopened_at is managed by the lifecycle trigger.' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.resolved_at IS DISTINCT FROM OLD.resolved_at
     OR NEW.reopened_at IS DISTINCT FROM OLD.reopened_at THEN
    RAISE EXCEPTION 'Lifecycle timestamps are managed by the lifecycle trigger.' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.category IS DISTINCT FROM OLD.category
     AND NOT EXISTS (
       SELECT 1 FROM public.categories
       WHERE code = NEW.category AND is_active IS TRUE
     ) THEN
    RAISE EXCEPTION 'Issue category must reference an active category.' USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- Core report identity and provenance are immutable for every actor.
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.ticket_number IS DISTINCT FROM OLD.ticket_number
     OR NEW.reporter_id IS DISTINCT FROM OLD.reporter_id
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.description IS DISTINCT FROM OLD.description
     OR NEW.building IS DISTINCT FROM OLD.building
     OR NEW.floor IS DISTINCT FROM OLD.floor
     OR NEW.room_or_area IS DISTINCT FROM OLD.room_or_area
     OR NEW.coordinates IS DISTINCT FROM OLD.coordinates
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Tampering blocked: core issue identity and report metadata are immutable.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF caller_is_admin THEN
    PERFORM public.assert_issue_attachment_paths(NEW.id, NEW.photo_urls, 3);
    PERFORM public.assert_issue_attachment_paths(NEW.id, NEW.resolution_photo_urls, 5);
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
  END IF;

  IF auth.uid() = OLD.reporter_id AND public.is_current_user_active_verified() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.ticket_number IS DISTINCT FROM OLD.ticket_number
       OR NEW.reporter_id IS DISTINCT FROM OLD.reporter_id
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.category IS DISTINCT FROM OLD.category
       OR NEW.priority IS DISTINCT FROM OLD.priority
       OR NEW.building IS DISTINCT FROM OLD.building
       OR NEW.floor IS DISTINCT FROM OLD.floor
       OR NEW.room_or_area IS DISTINCT FROM OLD.room_or_area
       OR NEW.coordinates IS DISTINCT FROM OLD.coordinates
       OR NEW.ai_suggested_category IS DISTINCT FROM OLD.ai_suggested_category
       OR NEW.ai_suggested_priority IS DISTINCT FROM OLD.ai_suggested_priority
       OR NEW.ai_summary IS DISTINCT FROM OLD.ai_summary
       OR NEW.ai_suggested_department IS DISTINCT FROM OLD.ai_suggested_department
       OR NEW.ai_status IS DISTINCT FROM OLD.ai_status
       OR NEW.assigned_department IS DISTINCT FROM OLD.assigned_department
       OR NEW.assigned_to_name IS DISTINCT FROM OLD.assigned_to_name
       OR NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes
       OR NEW.resolution_photo_urls IS DISTINCT FROM OLD.resolution_photo_urls
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Tampering blocked: students cannot modify protected issue fields.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF OLD.status = 'REPORTED' AND NEW.status = 'REPORTED'
       AND NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
      IF NOT (COALESCE(OLD.photo_urls, '{}'::TEXT[]) <@ COALESCE(NEW.photo_urls, '{}'::TEXT[])) THEN
        RAISE EXCEPTION 'Attachment references are append-only for students.'
          USING ERRCODE = 'insufficient_privilege';
      END IF;
      PERFORM public.assert_issue_attachment_paths(NEW.id, NEW.photo_urls, 3);
      NEW.updated_at := clock_timestamp();
      RETURN NEW;
    END IF;

    IF OLD.status = 'RESOLVED' AND NEW.status = 'REOPENED' THEN
      IF NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
        RAISE EXCEPTION 'Defect attachments cannot be modified during reopen.'
          USING ERRCODE = 'insufficient_privilege';
      END IF;
      NEW.updated_at := clock_timestamp();
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'Unauthorized issue mutation.' USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS tr_protect_issue_insert_integrity ON public.issues;
CREATE TRIGGER tr_protect_issue_insert_integrity
BEFORE INSERT ON public.issues
FOR EACH ROW EXECUTE FUNCTION public.protect_issue_insert_integrity();

DROP TRIGGER IF EXISTS tr_protect_issue_integrity ON public.issues;
CREATE TRIGGER tr_protect_issue_integrity
BEFORE UPDATE ON public.issues
FOR EACH ROW EXECUTE FUNCTION public.protect_issue_integrity();

-- 8. TRUSTED AUDIT AND NOTIFICATION GENERATION
CREATE OR REPLACE FUNCTION public.log_issue_lifecycle_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_context TEXT := CASE WHEN auth.uid() IS NULL THEN 'SYSTEM_SERVICE' ELSE 'USER' END;
  notif_title TEXT;
  notif_msg TEXT;
  notif_type public.notification_type := 'STATUS_UPDATE';
  dept_or_lead_changed BOOLEAN := FALSE;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.issue_updates (
      issue_id, author_id, previous_status, new_status, update_type, comment, is_internal, actor_context
    ) VALUES (
      NEW.id, NEW.reporter_id, NULL, NEW.status,
      'STATUS_CHANGE', 'Issue submitted and registered under ' || NEW.ticket_number,
      FALSE, 'USER'
    );
    RETURN NEW;
  END IF;

  dept_or_lead_changed := (
    OLD.assigned_department IS DISTINCT FROM NEW.assigned_department
    OR OLD.assigned_to_name IS DISTINCT FROM NEW.assigned_to_name
  ) AND (NEW.assigned_department IS NOT NULL OR NEW.assigned_to_name IS NOT NULL);

  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.issue_updates (
      issue_id, author_id, previous_status, new_status, update_type, comment, is_internal, actor_context
    ) VALUES (
      NEW.id, v_actor, OLD.status, NEW.status,
      CASE WHEN NEW.status = 'REOPENED' THEN 'REOPEN'::public.update_type
           WHEN NEW.status = 'RESOLVED' THEN 'RESOLUTION'::public.update_type
           ELSE 'STATUS_CHANGE'::public.update_type END,
      CASE WHEN NEW.status = 'REOPENED' THEN NEW.reopened_reason
           WHEN NEW.status = 'RESOLVED' THEN NEW.resolution_notes
           WHEN NEW.status = 'REJECTED' THEN NEW.resolution_notes
           WHEN NEW.status = 'UNDER_REVIEW' THEN 'Report moved to administrative review'
           WHEN NEW.status IN ('APPROVED', 'ACKNOWLEDGED') THEN 'Report approved for maintenance dispatch'
           ELSE 'Status transitioned from ' || OLD.status::TEXT || ' to ' || NEW.status::TEXT END,
      FALSE, v_context
    );

    IF NEW.status = 'UNDER_REVIEW' THEN
      notif_title := 'Report Under Review';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' is currently being reviewed by facilities administration.';
    ELSIF NEW.status IN ('APPROVED', 'ACKNOWLEDGED') THEN
      notif_title := 'Report Approved';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been approved for maintenance action.';
    ELSIF NEW.status = 'ASSIGNED' AND NOT dept_or_lead_changed THEN
      notif_title := 'Maintenance Assigned';
      notif_type := 'NEW_ASSIGNMENT';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been assigned to ' || COALESCE(NEW.assigned_department, 'the maintenance unit') || '.';
    ELSIF NEW.status = 'IN_PROGRESS' THEN
      notif_title := 'Maintenance In Progress';
      notif_msg := 'Repair work has commenced on ticket ' || NEW.ticket_number || '.';
    ELSIF NEW.status = 'RESOLVED' THEN
      notif_title := 'Issue Resolved';
      notif_type := 'ISSUE_RESOLVED';
      notif_msg := 'Work on ticket ' || NEW.ticket_number || ' is complete. You have 7 days to verify the resolution.';
    ELSIF NEW.status = 'REJECTED' THEN
      notif_title := 'Report Closed';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' was closed: ' || NEW.resolution_notes;
    ELSIF NEW.status = 'REOPENED' THEN
      notif_title := 'Report Reopened';
      notif_type := 'REOPENED';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been reopened for additional inspection.';
    END IF;

    IF notif_title IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, issue_id, title, message, type)
      VALUES (NEW.reporter_id, NEW.id, notif_title, notif_msg, notif_type);
    END IF;
  END IF;

  IF dept_or_lead_changed THEN
    INSERT INTO public.issue_updates (
      issue_id, author_id, previous_status, new_status, update_type, comment, is_internal, actor_context
    ) VALUES (
      NEW.id, v_actor, NEW.status, NEW.status, 'ASSIGNMENT',
      'Assigned to department: ' || COALESCE(NEW.assigned_department, 'General Facilities') ||
      CASE WHEN NEW.assigned_to_name IS NOT NULL THEN ' (Lead: ' || NEW.assigned_to_name || ')' ELSE '' END,
      FALSE, v_context
    );
    INSERT INTO public.notifications (user_id, issue_id, title, message, type)
    VALUES (
      NEW.reporter_id, NEW.id, 'Maintenance Assigned',
      'Ticket ' || NEW.ticket_number || ' has been assigned to ' ||
      COALESCE(NEW.assigned_department, 'facilities team') || '.', 'NEW_ASSIGNMENT'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_log_issue_lifecycle ON public.issues;
CREATE TRIGGER tr_log_issue_lifecycle
AFTER INSERT OR UPDATE ON public.issues
FOR EACH ROW EXECUTE FUNCTION public.log_issue_lifecycle_update();

CREATE OR REPLACE FUNCTION public.prevent_audit_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (
    SELECT 1 FROM public.issues WHERE id = OLD.issue_id
  ) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Security Policy: Audit history entries in issue_updates are permanently immutable.';
END;
$$;

DROP TRIGGER IF EXISTS tr_prevent_audit_tampering ON public.issue_updates;
CREATE TRIGGER tr_prevent_audit_tampering
BEFORE UPDATE OR DELETE ON public.issue_updates
FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_tampering();

CREATE OR REPLACE FUNCTION public.add_issue_note(
  p_issue_id UUID,
  p_comment TEXT,
  p_is_internal BOOLEAN DEFAULT FALSE
)
RETURNS public.issue_updates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_issue public.issues;
  v_note public.issue_updates;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only active, verified administrators may add issue notes.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF char_length(trim(COALESCE(p_comment, ''))) = 0 OR char_length(p_comment) > 2000 THEN
    RAISE EXCEPTION 'Issue note must contain 1 to 2000 characters.'
      USING ERRCODE = 'check_violation';
  END IF;
  SELECT * INTO v_issue FROM public.issues WHERE id = p_issue_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found.' USING ERRCODE = 'no_data_found';
  END IF;

  INSERT INTO public.issue_updates (
    issue_id, author_id, previous_status, new_status, update_type,
    comment, is_internal, actor_context
  ) VALUES (
    v_issue.id, auth.uid(), v_issue.status, v_issue.status, 'NOTE',
    trim(p_comment), COALESCE(p_is_internal, FALSE), 'USER'
  )
  RETURNING * INTO v_note;
  RETURN v_note;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_notification_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
BEGIN
  IF NOT public.is_current_user_active_verified()
     OR auth.uid() IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Only the active notification recipient may mark a notification read.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.issue_id IS DISTINCT FROM OLD.issue_id
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.message IS DISTINCT FROM OLD.message
     OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Notification content is immutable.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.is_read IS NOT TRUE OR NEW.read_at IS NULL THEN
    RAISE EXCEPTION 'Notifications may only be marked read.' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_protect_notification_integrity ON public.notifications;
CREATE TRIGGER tr_protect_notification_integrity
BEFORE UPDATE ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.protect_notification_integrity();

-- 9. RETENTION AND SECURITY AUDIT
CREATE TABLE IF NOT EXISTS public.retained_issue_archives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_issue_id UUID NOT NULL,
  reporter_id UUID,
  issue_snapshot JSONB NOT NULL,
  audit_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  deletion_actor_id UUID,
  deletion_context TEXT NOT NULL CHECK (deletion_context IN ('USER', 'SYSTEM_SERVICE')),
  archived_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.retained_issue_archives ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.archive_issue_before_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
BEGIN
  INSERT INTO public.retained_issue_archives (
    original_issue_id, reporter_id, issue_snapshot, audit_snapshot,
    deletion_actor_id, deletion_context
  ) VALUES (
    OLD.id,
    OLD.reporter_id,
    to_jsonb(OLD),
    COALESCE((
      SELECT jsonb_agg(to_jsonb(iu) ORDER BY iu.created_at)
      FROM public.issue_updates iu
      WHERE iu.issue_id = OLD.id
    ), '[]'::jsonb),
    auth.uid(),
    CASE WHEN auth.uid() IS NULL THEN 'SYSTEM_SERVICE' ELSE 'USER' END
  );
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS tr_archive_issue_before_delete ON public.issues;
CREATE TRIGGER tr_archive_issue_before_delete
BEFORE DELETE ON public.issues
FOR EACH ROW EXECUTE FUNCTION public.archive_issue_before_delete();

CREATE TABLE IF NOT EXISTS public.profile_security_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_profile_id UUID NOT NULL,
  actor_id UUID,
  old_role public.user_role,
  new_role public.user_role,
  old_is_active BOOLEAN,
  new_is_active BOOLEAN,
  actor_context TEXT NOT NULL CHECK (actor_context IN ('USER', 'SYSTEM_SERVICE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.profile_security_audit ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.log_profile_security_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    INSERT INTO public.profile_security_audit (
      target_profile_id, actor_id, old_role, new_role,
      old_is_active, new_is_active, actor_context
    ) VALUES (
      OLD.id, auth.uid(), OLD.role, NEW.role, OLD.is_active, NEW.is_active,
      CASE WHEN auth.uid() IS NULL THEN 'SYSTEM_SERVICE' ELSE 'USER' END
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_log_profile_security_change ON public.profiles;
CREATE TRIGGER tr_log_profile_security_change
AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.log_profile_security_change();

-- 10. ATOMIC API RATE LIMITS
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  subject_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (
    action IN ('issue_create', 'attachment_upload', 'ai_triage', 'issue_reopen')
  ),
  window_started_at TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0),
  PRIMARY KEY (subject_id, action, window_started_at)
);
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.consume_api_rate_limit(p_action TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_limit INTEGER;
  v_window TIMESTAMPTZ := date_trunc('minute', clock_timestamp());
BEGIN
  IF NOT public.is_current_user_active_verified() THEN
    RETURN FALSE;
  END IF;

  v_limit := CASE p_action
    WHEN 'issue_create' THEN 8
    WHEN 'attachment_upload' THEN 20
    WHEN 'ai_triage' THEN 6
    WHEN 'issue_reopen' THEN 5
    ELSE NULL
  END;

  IF v_limit IS NULL THEN
    RAISE EXCEPTION 'Unsupported rate-limit action.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  INSERT INTO public.api_rate_limits (
    subject_id, action, window_started_at, request_count
  ) VALUES (
    auth.uid(), p_action, v_window, 1
  )
  ON CONFLICT (subject_id, action, window_started_at) DO UPDATE
  SET request_count = public.api_rate_limits.request_count + 1
  WHERE public.api_rate_limits.request_count < v_limit;

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_campusfix_retention(
  p_rate_limit_hours INTEGER DEFAULT 24,
  p_archive_days INTEGER DEFAULT 365
)
RETURNS TABLE(rate_limit_rows_deleted BIGINT, archive_rows_deleted BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_rate_limit_rows BIGINT;
  v_archive_rows BIGINT;
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Only trusted service contexts may run retention cleanup.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_rate_limit_hours < 1 OR p_archive_days < 1 THEN
    RAISE EXCEPTION 'Retention intervals must be positive.' USING ERRCODE = 'check_violation';
  END IF;

  WITH deleted AS (
    DELETE FROM public.api_rate_limits
    WHERE window_started_at < clock_timestamp() - make_interval(hours => p_rate_limit_hours)
    RETURNING 1
  ) SELECT count(*) INTO v_rate_limit_rows FROM deleted;

  WITH deleted AS (
    DELETE FROM public.retained_issue_archives
    WHERE archived_at < clock_timestamp() - make_interval(days => p_archive_days)
    RETURNING 1
  ) SELECT count(*) INTO v_archive_rows FROM deleted;

  rate_limit_rows_deleted := v_rate_limit_rows;
  archive_rows_deleted := v_archive_rows;
  RETURN NEXT;
END;
$$;

-- 11. STORAGE BUCKET AND POLICIES
INSERT INTO storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
) VALUES (
  'issue-attachments',
  'issue-attachments',
  FALSE,
  5242880,
  ARRAY['image/jpeg','image/png','image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

-- Remove stale and unexpected Storage policies that refer to the issue attachment bucket.
DO $$
DECLARE
  policy_record RECORD;
BEGIN
  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        policyname LIKE 'issue_attachment%'
        OR policyname LIKE 'issue_attachments%'
        OR COALESCE(qual, '') LIKE '%issue-attachments%'
        OR COALESCE(with_check, '') LIKE '%issue-attachments%'
      )
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON storage.objects',
      policy_record.policyname
    );
  END LOOP;
END $$;

CREATE POLICY "issue_attachments_insert"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'issue-attachments'
  AND name ~ '^issues/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[A-Za-z0-9._-]+$'
  AND position('..' IN name) = 0
  AND public.is_current_user_active_verified()
  AND (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.issues
      WHERE issues.id::TEXT = (storage.foldername(name))[2]
        AND issues.reporter_id = auth.uid()
        AND issues.status = 'REPORTED'
    )
  )
);

CREATE POLICY "issue_attachments_select"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'issue-attachments'
  AND name ~ '^issues/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[A-Za-z0-9._-]+$'
  AND position('..' IN name) = 0
  AND public.is_current_user_active_verified()
  AND (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.issues
      WHERE issues.id::TEXT = (storage.foldername(name))[2]
        AND issues.reporter_id = auth.uid()
    )
  )
);

CREATE POLICY "issue_attachments_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'issue-attachments'
  AND public.is_admin()
  AND name ~ '^issues/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[A-Za-z0-9._-]+$'
  AND position('..' IN name) = 0
);

-- 12. REMOVE ALL EXISTING PUBLIC POLICIES FROM THE APPLICATION TABLES, THEN RECREATE ONLY SAFE POLICIES
DO $$
DECLARE
  v_table TEXT;
  v_policy TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'ticket_counters','profiles','issues','assignments','issue_updates',
    'issue_groups','issue_group_members','notifications','categories',
    'campus_locations','retained_issue_archives','profile_security_audit',
    'api_rate_limits'
  ] LOOP
    FOR v_policy IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = v_table
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_policy, v_table);
    END LOOP;
  END LOOP;
END $$;

ALTER TABLE public.ticket_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.retained_issue_archives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_security_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select_policy" ON public.profiles
FOR SELECT TO authenticated
USING (
  public.is_current_user_active_verified()
  AND (auth.uid() = id OR public.is_admin())
);

CREATE POLICY "profiles_update_policy" ON public.profiles
FOR UPDATE TO authenticated
USING (
  public.is_current_user_active_verified()
  AND (auth.uid() = id OR public.is_admin())
)
WITH CHECK (
  public.is_current_user_active_verified()
  AND (auth.uid() = id OR public.is_admin())
);

CREATE POLICY "profiles_insert_policy" ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

CREATE POLICY "issues_select_policy" ON public.issues
FOR SELECT TO authenticated
USING (
  public.is_current_user_active_verified()
  AND (auth.uid() = reporter_id OR public.is_admin())
);

CREATE POLICY "issues_insert_policy" ON public.issues
FOR INSERT TO authenticated
WITH CHECK (
  public.is_current_user_active_verified()
  AND auth.uid() = reporter_id
  AND status = 'REPORTED'
  AND assigned_department IS NULL
  AND assigned_to_name IS NULL
  AND resolution_notes IS NULL
  AND resolution_photo_urls = '{}'::TEXT[]
);

CREATE POLICY "issues_update_policy" ON public.issues
FOR UPDATE TO authenticated
USING (
  public.is_current_user_active_verified()
  AND (public.is_admin() OR (auth.uid() = reporter_id AND status IN ('RESOLVED', 'REPORTED')))
)
WITH CHECK (
  public.is_current_user_active_verified()
  AND (public.is_admin() OR (auth.uid() = reporter_id AND status IN ('REOPENED', 'REPORTED')))
);

CREATE POLICY "issues_delete_policy" ON public.issues
FOR DELETE TO authenticated
USING (FALSE);

CREATE POLICY "assignments_select_policy" ON public.assignments
FOR SELECT TO authenticated
USING (
  public.is_current_user_active_verified()
  AND (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.issues
      WHERE issues.id = assignments.issue_id
        AND issues.reporter_id = auth.uid()
    )
  )
);

CREATE POLICY "assignments_admin_manage_policy" ON public.assignments
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY "updates_select_policy" ON public.issue_updates
FOR SELECT TO authenticated
USING (
  public.is_current_user_active_verified()
  AND (
    public.is_admin()
    OR (
      is_internal IS FALSE
      AND EXISTS (
        SELECT 1 FROM public.issues
        WHERE issues.id = issue_updates.issue_id
          AND issues.reporter_id = auth.uid()
      )
    )
  )
);

CREATE POLICY "updates_insert_policy" ON public.issue_updates
FOR INSERT TO authenticated
WITH CHECK (FALSE);

CREATE POLICY "groups_admin_policy" ON public.issue_groups
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY "group_members_admin_policy" ON public.issue_group_members
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY "notifications_select_policy" ON public.notifications
FOR SELECT TO authenticated
USING (
  public.is_current_user_active_verified()
  AND auth.uid() = user_id
);

CREATE POLICY "notifications_update_policy" ON public.notifications
FOR UPDATE TO authenticated
USING (
  public.is_current_user_active_verified()
  AND auth.uid() = user_id
)
WITH CHECK (
  public.is_current_user_active_verified()
  AND auth.uid() = user_id
);

CREATE POLICY "notifications_delete_policy" ON public.notifications
FOR DELETE TO authenticated
USING (
  public.is_current_user_active_verified()
  AND auth.uid() = user_id
);

CREATE POLICY "notifications_insert_policy" ON public.notifications
FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

CREATE POLICY "categories_select_policy" ON public.categories
FOR SELECT TO authenticated
USING (
  public.is_current_user_active_verified()
  AND (is_active IS TRUE OR public.is_admin())
);

CREATE POLICY "categories_admin_manage_policy" ON public.categories
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY "locations_select_policy" ON public.campus_locations
FOR SELECT TO authenticated
USING (
  public.is_current_user_active_verified()
  AND (is_active IS TRUE OR public.is_admin())
);

CREATE POLICY "locations_admin_manage_policy" ON public.campus_locations
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- 13. APPLICATION TABLE PRIVILEGES
-- RLS controls row access; these grants provide the required SQL operations.
-- No direct access is granted to ticket counters or internal system tables.

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.issues TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;
GRANT SELECT ON public.issue_updates TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.issue_groups TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.issue_group_members TO authenticated;
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.campus_locations TO authenticated;

-- Narrow service-role access to the issue triage and duplicate-detection route.
GRANT SELECT, UPDATE ON public.issues TO service_role;
GRANT SELECT, INSERT ON public.issue_groups TO service_role;
GRANT SELECT, INSERT ON public.issue_group_members TO service_role;

-- 14. FUNCTION OWNERSHIP, SEARCH PATHS AND LEAST-PUBLICITY GRANTS

ALTER FUNCTION public.is_trusted_service_context() OWNER TO postgres;
ALTER FUNCTION public.is_current_user_active_verified() OWNER TO postgres;
ALTER FUNCTION public.is_admin() OWNER TO postgres;
ALTER FUNCTION public.generate_ticket_number() OWNER TO postgres;
ALTER FUNCTION public.handle_new_user() OWNER TO postgres;
ALTER FUNCTION public.protect_profile_insert_security() OWNER TO postgres;
ALTER FUNCTION public.protect_profile_security() OWNER TO postgres;
ALTER FUNCTION public.is_valid_issue_transition(public.issue_status, public.issue_status) OWNER TO postgres;
ALTER FUNCTION public.assert_issue_attachment_paths(UUID, TEXT[], INTEGER) OWNER TO postgres;
ALTER FUNCTION public.protect_issue_insert_integrity() OWNER TO postgres;
ALTER FUNCTION public.protect_issue_integrity() OWNER TO postgres;
ALTER FUNCTION public.log_issue_lifecycle_update() OWNER TO postgres;
ALTER FUNCTION public.prevent_audit_tampering() OWNER TO postgres;
ALTER FUNCTION public.add_issue_note(UUID, TEXT, BOOLEAN) OWNER TO postgres;
ALTER FUNCTION public.protect_notification_integrity() OWNER TO postgres;
ALTER FUNCTION public.archive_issue_before_delete() OWNER TO postgres;
ALTER FUNCTION public.log_profile_security_change() OWNER TO postgres;
ALTER FUNCTION public.consume_api_rate_limit(TEXT) OWNER TO postgres;
ALTER FUNCTION public.cleanup_campusfix_retention(INTEGER, INTEGER) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.is_trusted_service_context() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_trusted_service_context() TO service_role;

REVOKE ALL ON FUNCTION public.is_current_user_active_verified() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_active_verified() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.generate_ticket_number() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_profile_insert_security() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_profile_security() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_valid_issue_transition(public.issue_status, public.issue_status) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_issue_attachment_paths(UUID, TEXT[], INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_issue_insert_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_issue_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_issue_lifecycle_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_audit_tampering() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_notification_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.archive_issue_before_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_profile_security_change() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.add_issue_note(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_issue_note(UUID, TEXT, BOOLEAN) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.consume_api_rate_limit(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.cleanup_campusfix_retention(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_campusfix_retention(INTEGER, INTEGER) TO service_role;

REVOKE ALL ON TABLE public.retained_issue_archives,
  public.profile_security_audit,
  public.api_rate_limits
FROM PUBLIC, anon, authenticated;

COMMIT;
