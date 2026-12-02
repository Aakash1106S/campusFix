-- CampusFix Migration: Comprehensive Trigger, Context & Integrity Security Hardening
-- 20261202000001_trigger_security_hardening.sql
-- Additive, idempotent hardening applied after 20261201000002_security_hardening.sql.
-- Does NOT alter Migrations 01-06 history.

-- 1. FAIL-CLOSED TRUSTED SERVER / SERVICE-ROLE CONTEXT HELPER
-- Evaluates both legacy `request.jwt.claim.role` and PostgREST v12 JSON `request.jwt.claims`.
-- Never treats an empty/missing claim from PostgREST `authenticator` as trusted.
CREATE OR REPLACE FUNCTION public.is_trusted_service_context()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_jwt_role TEXT;
  v_claims_raw TEXT;
BEGIN
  v_jwt_role := NULLIF(trim(current_setting('request.jwt.claim.role', true)), '');
  v_claims_raw := NULLIF(trim(current_setting('request.jwt.claims', true)), '');

  IF v_jwt_role IS NULL AND v_claims_raw IS NOT NULL THEN
    BEGIN
      v_jwt_role := NULLIF(trim(v_claims_raw::jsonb ->> 'role'), '');
    EXCEPTION WHEN OTHERS THEN
      -- Malformed JWT claims JSON must fail closed
      RETURN FALSE;
    END;
  END IF;

  -- Explicit Supabase service_role JWT (no user sub impersonated)
  IF auth.uid() IS NULL AND v_jwt_role = 'service_role' THEN
    RETURN TRUE;
  END IF;

  -- Direct superuser / SQL Editor / migration session (no JWT claims, never PostgREST authenticator)
  IF auth.uid() IS NULL AND v_jwt_role IS NULL AND v_claims_raw IS NULL THEN
    IF session_user IN ('postgres', 'supabase_admin')
       OR EXISTS (
         SELECT 1 FROM pg_catalog.pg_roles
         WHERE rolname = session_user AND rolsuper = TRUE
       ) THEN
      RETURN TRUE;
    END IF;
  END IF;

  RETURN FALSE;
END;
$$;

-- 2. PREVENT CLIENT-SUPPLIED ticket_number SPOOFING IN generate_ticket_number()
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_yr INTEGER := EXTRACT(YEAR FROM (NOW() AT TIME ZONE 'UTC'))::INTEGER;
  seq_num BIGINT;
BEGIN
  -- Non-trusted callers always receive an authoritative server-generated CF-YYYY-XXXX number
  IF NOT public.is_trusted_service_context()
     OR NEW.ticket_number IS NULL
     OR trim(NEW.ticket_number) = '' THEN
    INSERT INTO public.ticket_counters (year, current_val)
    VALUES (current_yr, 1)
    ON CONFLICT (year) DO UPDATE
    SET current_val = public.ticket_counters.current_val + 1
    RETURNING current_val INTO seq_num;

    NEW.ticket_number := 'CF-' || current_yr::TEXT || '-' || lpad(seq_num::TEXT, 4, '0');
  END IF;

  RETURN NEW;
END;
$$;

-- 3. HARDEN handle_new_user() SIGNUP METADATA & DUPLICATE SAFETY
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
  v_dept TEXT;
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
  v_dept := left(NULLIF(trim(NEW.raw_user_meta_data->>'department'), ''), 80);

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    role,
    student_id_number,
    phone_number,
    department,
    is_active
  )
  VALUES (
    NEW.id,
    NEW.email,
    v_full_name,
    'STUDENT',
    v_student_id,
    v_phone,
    v_dept,
    TRUE
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      full_name = COALESCE(NULLIF(trim(EXCLUDED.full_name), ''), public.profiles.full_name),
      student_id_number = COALESCE(EXCLUDED.student_id_number, public.profiles.student_id_number),
      phone_number = COALESCE(EXCLUDED.phone_number, public.profiles.phone_number),
      department = COALESCE(EXCLUDED.department, public.profiles.department),
      updated_at = NOW();

  RETURN NEW;
END;
$$;

-- 4. HARDENED PROFILE SECURITY TRIGGERS (FAIL-CLOSED + NULL-SAFE)
CREATE OR REPLACE FUNCTION public.protect_profile_insert_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF public.is_trusted_service_context() THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    caller_is_admin := public.is_admin();
  END IF;

  IF NOT caller_is_admin AND (
    NEW.role IS DISTINCT FROM 'STUDENT' OR
    NEW.is_active IS DISTINCT FROM TRUE
  ) THEN
    RAISE EXCEPTION 'Privilege Escalation Blocked: Direct insertion of privileged or inactive profiles is forbidden.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_profile_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF public.is_trusted_service_context() THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    caller_is_admin := public.is_admin();
  END IF;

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

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- 5. HARDENED ISSUE INSERT & UPDATE INTEGRITY (ALL PROTECTED COLUMNS + NULL-SAFE)
CREATE OR REPLACE FUNCTION public.protect_issue_insert_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF public.is_trusted_service_context() THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    caller_is_admin := public.is_admin();
  END IF;

  IF NOT caller_is_admin THEN
    IF auth.uid() IS NULL OR NEW.reporter_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Unauthorized: Issues may only be submitted for the authenticated reporter.';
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
      RAISE EXCEPTION 'Tampering Blocked: Students cannot inject status, AI, assignment, resolution, or pre-attached photo fields on insert.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_protect_issue_insert_integrity ON public.issues;
CREATE TRIGGER tr_protect_issue_insert_integrity
BEFORE INSERT ON public.issues
FOR EACH ROW
EXECUTE FUNCTION public.protect_issue_insert_integrity();

CREATE OR REPLACE FUNCTION public.protect_issue_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
  v_path TEXT;
BEGIN
  IF public.is_trusted_service_context() THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    caller_is_admin := public.is_admin();
  END IF;

  IF caller_is_admin THEN
    -- Reset resolved_at on every transition into RESOLVED (handles re-resolved tickets cleanly)
    IF NEW.status = 'RESOLVED' AND OLD.status IS DISTINCT FROM 'RESOLVED' THEN
      IF NEW.resolved_at IS NULL OR NEW.resolved_at IS NOT DISTINCT FROM OLD.resolved_at THEN
        NEW.resolved_at := clock_timestamp();
      END IF;
    END IF;
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
  END IF;

  IF auth.uid() = OLD.reporter_id THEN
    -- Guard ALL identity, core metadata, AI, assignment, resolution, and creation fields
    IF NEW.id IS DISTINCT FROM OLD.id OR
       NEW.ticket_number IS DISTINCT FROM OLD.ticket_number OR
       NEW.reporter_id IS DISTINCT FROM OLD.reporter_id OR
       NEW.title IS DISTINCT FROM OLD.title OR
       NEW.description IS DISTINCT FROM OLD.description OR
       NEW.category IS DISTINCT FROM OLD.category OR
       NEW.priority IS DISTINCT FROM OLD.priority OR
       NEW.building IS DISTINCT FROM OLD.building OR
       NEW.floor IS DISTINCT FROM OLD.floor OR
       NEW.room_or_area IS DISTINCT FROM OLD.room_or_area OR
       NEW.coordinates IS DISTINCT FROM OLD.coordinates OR
       NEW.ai_suggested_category IS DISTINCT FROM OLD.ai_suggested_category OR
       NEW.ai_suggested_priority IS DISTINCT FROM OLD.ai_suggested_priority OR
       NEW.ai_summary IS DISTINCT FROM OLD.ai_summary OR
       NEW.ai_suggested_department IS DISTINCT FROM OLD.ai_suggested_department OR
       NEW.ai_status IS DISTINCT FROM OLD.ai_status OR
       NEW.assigned_department IS DISTINCT FROM OLD.assigned_department OR
       NEW.assigned_to_name IS DISTINCT FROM OLD.assigned_to_name OR
       NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes OR
       NEW.resolution_photo_urls IS DISTINCT FROM OLD.resolution_photo_urls OR
       NEW.resolved_at IS DISTINCT FROM OLD.resolved_at OR
       NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Tampering Blocked: Students cannot modify protected issue fields or administrative metadata.';
    END IF;

    -- Case A: Initial photo attachment while status remains REPORTED
    IF OLD.status = 'REPORTED' AND NEW.status = 'REPORTED' AND NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
      IF NEW.reopened_at IS DISTINCT FROM OLD.reopened_at
         OR NEW.reopened_reason IS DISTINCT FROM OLD.reopened_reason THEN
        RAISE EXCEPTION 'Tampering Blocked: Reopen fields cannot be modified on REPORTED issues.';
      END IF;
      IF COALESCE(array_length(NEW.photo_urls, 1), 0) > 3 THEN
        RAISE EXCEPTION 'Photo Limit Exceeded: Maximum 3 attachments per issue.';
      END IF;
      FOREACH v_path IN ARRAY COALESCE(NEW.photo_urls, '{}'::TEXT[]) LOOP
        IF v_path !~ ('^issues/' || OLD.id::TEXT || '/[A-Za-z0-9._-]+$') OR position('..' IN v_path) > 0 THEN
          RAISE EXCEPTION 'Invalid Attachment Path: Photos must reside directly under issues/%/.', OLD.id;
        END IF;
      END LOOP;

      NEW.updated_at := NOW();
      RETURN NEW;
    END IF;

    -- Case B: Reopening an eligible resolved report within 7 days
    IF OLD.status = 'RESOLVED' AND NEW.status = 'REOPENED' THEN
      IF NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
        RAISE EXCEPTION 'Tampering Blocked: Defect attachments cannot be modified during reopen.';
      END IF;
      IF NEW.reopened_reason IS NULL OR char_length(trim(NEW.reopened_reason)) < 5 THEN
        RAISE EXCEPTION 'A detailed justification (minimum 5 characters) is required to reopen a resolved report.';
      END IF;
      IF OLD.resolved_at IS NOT NULL AND (NOW() - OLD.resolved_at) > INTERVAL '7 days' THEN
        RAISE EXCEPTION 'Reopen Window Expired: Reports may only be reopened within 7 days of resolution.';
      END IF;

      NEW.reopened_at := NOW();
      NEW.updated_at := NOW();
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Unauthorized: Students can only attach initial photos or reopen eligible resolved tickets.';
  END IF;

  RAISE EXCEPTION 'Unauthorized: Only active campus administrators may update this issue.';
END;
$$;

-- 6. LIFECYCLE AUDIT & NOTIFICATION COMPLETENESS (INCLUDING ASSIGNED TRANSITION FALLBACK)
CREATE OR REPLACE FUNCTION public.log_issue_lifecycle_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  current_actor UUID := auth.uid();
  notif_title TEXT;
  notif_msg TEXT;
  notif_type public.notification_type := 'STATUS_UPDATE';
  dept_or_lead_changed BOOLEAN := FALSE;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.issue_updates (
      issue_id,
      author_id,
      previous_status,
      new_status,
      update_type,
      comment,
      is_internal
    ) VALUES (
      NEW.id,
      NEW.reporter_id,
      NULL,
      NEW.status,
      'STATUS_CHANGE',
      'Issue submitted and registered under ' || NEW.ticket_number,
      FALSE
    );
    RETURN NEW;
  END IF;

  dept_or_lead_changed := (
    OLD.assigned_department IS DISTINCT FROM NEW.assigned_department OR
    OLD.assigned_to_name IS DISTINCT FROM NEW.assigned_to_name
  ) AND (NEW.assigned_department IS NOT NULL OR NEW.assigned_to_name IS NOT NULL);

  IF TG_OP = 'UPDATE' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.issue_updates (
      issue_id,
      author_id,
      previous_status,
      new_status,
      update_type,
      comment,
      is_internal
    ) VALUES (
      NEW.id,
      COALESCE(current_actor, NEW.reporter_id),
      OLD.status,
      NEW.status,
      CASE
        WHEN NEW.status = 'REOPENED' THEN 'REOPEN'::public.update_type
        WHEN NEW.status = 'RESOLVED' THEN 'RESOLUTION'::public.update_type
        ELSE 'STATUS_CHANGE'::public.update_type
      END,
      CASE
        WHEN NEW.status = 'REOPENED' THEN COALESCE(NEW.reopened_reason, 'Issue reopened by student reporter')
        WHEN NEW.status = 'RESOLVED' THEN COALESCE(NEW.resolution_notes, 'Issue marked as resolved')
        WHEN NEW.status = 'REJECTED' THEN COALESCE(NEW.resolution_notes, 'Issue reviewed and rejected')
        WHEN NEW.status = 'UNDER_REVIEW' THEN 'Report moved to administrative review'
        WHEN NEW.status IN ('APPROVED', 'ACKNOWLEDGED') THEN 'Report approved for maintenance dispatch'
        ELSE 'Status transitioned from ' || OLD.status::TEXT || ' to ' || NEW.status::TEXT
      END,
      FALSE
    );

    IF NEW.status = 'UNDER_REVIEW' THEN
      notif_title := 'Report Under Review';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' is currently being reviewed by facilities administration.';
    ELSIF NEW.status IN ('APPROVED', 'ACKNOWLEDGED') THEN
      notif_title := 'Report Approved';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been approved for maintenance action.';
    ELSIF NEW.status = 'ASSIGNED' AND NOT dept_or_lead_changed THEN
      notif_title := 'Maintenance Assigned';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been assigned to ' || COALESCE(NEW.assigned_department, 'the maintenance unit') || '.';
      notif_type := 'NEW_ASSIGNMENT';
    ELSIF NEW.status = 'IN_PROGRESS' THEN
      notif_title := 'Maintenance In Progress';
      notif_msg := 'Repair work has commenced on ticket ' || NEW.ticket_number || '.';
    ELSIF NEW.status = 'RESOLVED' THEN
      notif_title := 'Issue Resolved';
      notif_msg := 'Work on ticket ' || NEW.ticket_number || ' is complete. You have 7 days to verify the resolution.';
      notif_type := 'ISSUE_RESOLVED';
    ELSIF NEW.status = 'REJECTED' THEN
      notif_title := 'Report Closed';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' was closed: ' || COALESCE(NEW.resolution_notes, 'Non-actionable');
    ELSIF NEW.status = 'REOPENED' THEN
      notif_title := 'Report Reopened';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been reopened for additional inspection.';
      notif_type := 'REOPENED';
    END IF;

    IF notif_title IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, issue_id, title, message, type)
      VALUES (NEW.reporter_id, NEW.id, notif_title, notif_msg, notif_type);
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND dept_or_lead_changed THEN
    INSERT INTO public.issue_updates (
      issue_id,
      author_id,
      previous_status,
      new_status,
      update_type,
      comment,
      is_internal
    ) VALUES (
      NEW.id,
      COALESCE(current_actor, NEW.reporter_id),
      NEW.status,
      NEW.status,
      'ASSIGNMENT',
      'Assigned to department: ' || COALESCE(NEW.assigned_department, 'General Facilities') ||
      CASE WHEN NEW.assigned_to_name IS NOT NULL THEN ' (Lead: ' || NEW.assigned_to_name || ')' ELSE '' END,
      FALSE
    );

    INSERT INTO public.notifications (user_id, issue_id, title, message, type)
    VALUES (
      NEW.reporter_id,
      NEW.id,
      'Maintenance Assigned',
      'Ticket ' || NEW.ticket_number || ' has been assigned to ' || COALESCE(NEW.assigned_department, 'facilities team') || '.',
      'NEW_ASSIGNMENT'
    );
  END IF;

  RETURN NEW;
END;
$$;

-- 7. AUDIT IMMUTABILITY (FIXED search_path + SAFE PARENT CASCADE DELETION)
CREATE OR REPLACE FUNCTION public.prevent_audit_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Permit cascade cleanup ONLY when parent issue no longer exists (ON DELETE CASCADE)
  IF TG_OP = 'DELETE' AND NOT EXISTS (
    SELECT 1 FROM public.issues WHERE id = OLD.issue_id
  ) THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Security Policy: Audit history entries in issue_updates are permanently immutable.';
END;
$$;

-- 8. HARDEN FUNCTION EXECUTE GRANTS
REVOKE ALL ON FUNCTION public.is_trusted_service_context() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_trusted_service_context() TO service_role;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.generate_ticket_number() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_profile_insert_security() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_profile_security() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_issue_insert_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_issue_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_issue_lifecycle_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_audit_tampering() FROM PUBLIC, anon, authenticated;
