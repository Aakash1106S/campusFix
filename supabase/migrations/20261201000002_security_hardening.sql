-- CampusFix Migration: Pre-Deployment Security & Signup Metadata Hardening
-- 20261201000002_security_hardening.sql
-- Additive hardening applied cleanly after 20261201000001_catalogs_and_lifecycle.sql.

-- 1. PROTECT public.ticket_counters WITH ROW LEVEL SECURITY
-- Zero permissive policies for anon or authenticated users;
-- public.generate_ticket_number() runs as SECURITY DEFINER and continues operating normally.
ALTER TABLE public.ticket_counters ENABLE ROW LEVEL SECURITY;

-- 2. REQUIRE is_active = TRUE IN public.is_admin()
-- Prevents deactivated administrators from passing RLS checks with unexpired JWTs.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'ADMIN'
      AND is_active = TRUE
  );
$$;

-- 3. REQUIRE is_active = TRUE IN TRIGGER-LEVEL ADMIN CHECKS
CREATE OR REPLACE FUNCTION public.protect_profile_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') NOT IN ('anon', 'authenticated') THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role = 'ADMIN'
        AND is_active = TRUE
    ) INTO caller_is_admin;
  END IF;

  IF NEW.role != OLD.role AND NOT caller_is_admin THEN
    RAISE EXCEPTION 'Privilege Escalation Blocked: Unauthorized modification of user role.';
  END IF;

  IF NOT caller_is_admin THEN
    IF NEW.id != OLD.id THEN
      RAISE EXCEPTION 'Security Violation: Profile ID is immutable.';
    END IF;
    IF NEW.email != OLD.email THEN
      RAISE EXCEPTION 'Security Violation: Email address must be updated through auth verification.';
    END IF;
    IF NEW.is_active != OLD.is_active THEN
      RAISE EXCEPTION 'Security Violation: Account activation status can only be changed by administrators.';
    END IF;
    IF NEW.created_at != OLD.created_at THEN
      NEW.created_at := OLD.created_at;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_issue_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') NOT IN ('anon', 'authenticated') THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role = 'ADMIN'
        AND is_active = TRUE
    ) INTO caller_is_admin;
  END IF;

  IF caller_is_admin THEN
    IF NEW.status = 'RESOLVED' AND OLD.status != 'RESOLVED' AND NEW.resolved_at IS NULL THEN
      NEW.resolved_at := NOW();
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF auth.uid() = OLD.reporter_id THEN
    -- Case A: Attaching uploaded defect photo paths right after submission while status is REPORTED
    IF OLD.status = 'REPORTED' AND NEW.status = 'REPORTED' AND NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
      IF COALESCE(array_length(NEW.photo_urls, 1), 0) > 3 THEN
        RAISE EXCEPTION 'Photo Limit Exceeded: Maximum 3 attachments per issue.';
      END IF;
      IF NEW.title != OLD.title OR
         NEW.description != OLD.description OR
         NEW.category != OLD.category OR
         NEW.priority != OLD.priority OR
         NEW.building != OLD.building OR
         NEW.floor != OLD.floor OR
         NEW.room_or_area != OLD.room_or_area OR
         NEW.assigned_department IS DISTINCT FROM OLD.assigned_department OR
         NEW.assigned_to_name IS DISTINCT FROM OLD.assigned_to_name OR
         NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes THEN
        RAISE EXCEPTION 'Tampering Blocked: Students cannot modify issue metadata while attaching photos.';
      END IF;
      NEW.updated_at := NOW();
      RETURN NEW;
    END IF;

    -- Case B: Reopening a resolved report within 7 days
    IF OLD.status = 'RESOLVED' AND NEW.status = 'REOPENED' THEN
      IF NEW.reopened_reason IS NULL OR char_length(trim(NEW.reopened_reason)) < 5 THEN
        RAISE EXCEPTION 'A detailed justification (minimum 5 characters) is required to reopen a resolved report.';
      END IF;

      IF OLD.resolved_at IS NOT NULL AND (NOW() - OLD.resolved_at) > INTERVAL '7 days' THEN
        RAISE EXCEPTION 'Reopen Window Expired: Reports may only be reopened within 7 days of resolution.';
      END IF;

      IF NEW.title != OLD.title OR
         NEW.description != OLD.description OR
         NEW.category != OLD.category OR
         NEW.priority != OLD.priority OR
         NEW.building != OLD.building OR
         NEW.floor != OLD.floor OR
         NEW.room_or_area != OLD.room_or_area OR
         NEW.assigned_department IS DISTINCT FROM OLD.assigned_department OR
         NEW.assigned_to_name IS DISTINCT FROM OLD.assigned_to_name OR
         NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes THEN
        RAISE EXCEPTION 'Tampering Blocked: Students cannot modify core issue metadata or administrative notes.';
      END IF;

      NEW.reopened_at := NOW();
      NEW.updated_at := NOW();
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Unauthorized: Students can only attach initial photos or reopen their own resolved tickets.';
    END IF;
  END IF;

  RAISE EXCEPTION 'Unauthorized: Only campus administrators may update this issue.';
END;
$$;

-- 4. PRESERVE OPTIONAL SIGNUP METADATA IN handle_new_user()
-- Ensures student_id_number and phone_number submitted during registration are saved
-- even when email confirmation is enabled and no active session exists yet.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_full_name TEXT;
  v_student_id TEXT;
  v_phone TEXT;
BEGIN
  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(NEW.email, '@', 1)
  );
  v_student_id := NULLIF(trim(NEW.raw_user_meta_data->>'student_id_number'), '');
  v_phone := NULLIF(trim(NEW.raw_user_meta_data->>'phone_number'), '');

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    role,
    student_id_number,
    phone_number,
    is_active
  )
  VALUES (
    NEW.id,
    NEW.email,
    v_full_name,
    'STUDENT',
    v_student_id,
    v_phone,
    TRUE
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      full_name = COALESCE(NULLIF(trim(EXCLUDED.full_name), ''), public.profiles.full_name),
      student_id_number = COALESCE(EXCLUDED.student_id_number, public.profiles.student_id_number),
      phone_number = COALESCE(EXCLUDED.phone_number, public.profiles.phone_number),
      updated_at = NOW();

  RETURN NEW;
END;
$$;

-- 5. SECURE PROFILE INSERTION (RLS + BEFORE INSERT ROLE GUARD)
-- Direct profile insertion is restricted to active administrators;
-- normal signup profiles are created exclusively by SECURITY DEFINER handle_new_user().
DROP POLICY IF EXISTS "profiles_insert_policy" ON public.profiles;
CREATE POLICY "profiles_insert_policy"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin()
);

CREATE OR REPLACE FUNCTION public.protect_profile_insert_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') NOT IN ('anon', 'authenticated') THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND role = 'ADMIN'
        AND is_active = TRUE
    ) INTO caller_is_admin;
  END IF;

  IF NOT caller_is_admin AND NEW.role != 'STUDENT' THEN
    RAISE EXCEPTION 'Privilege Escalation Blocked: Direct insertion of ADMIN profiles is forbidden.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_protect_profile_insert_security ON public.profiles;
CREATE TRIGGER tr_protect_profile_insert_security
BEFORE INSERT ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.protect_profile_insert_security();
