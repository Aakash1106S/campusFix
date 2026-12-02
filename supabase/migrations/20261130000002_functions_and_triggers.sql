-- CampusFix Migration: Functions and Security Triggers
-- 20261130000002_functions_and_triggers.sql
-- Implements atomic ticket generation, automated audit trails, and strict role-escalation defenses.

-- 1. CONCURRENCY-SAFE ATOMIC TICKET GENERATOR (CF-YYYY-XXXX)
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_yr INTEGER := EXTRACT(YEAR FROM CURRENT_DATE);
  seq_num BIGINT;
BEGIN
  -- Generate ticket number only if not provided
  IF NEW.ticket_number IS NULL OR NEW.ticket_number = '' THEN
    -- Atomic upsert ensures strict serializability across concurrent submissions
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

DROP TRIGGER IF EXISTS tr_generate_ticket_number ON public.issues;
CREATE TRIGGER tr_generate_ticket_number
BEFORE INSERT ON public.issues
FOR EACH ROW
EXECUTE FUNCTION public.generate_ticket_number();

-- 2. AUTOMATED PROFILE CREATION ON USER SIGNUP (DEFAULT 'STUDENT')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  -- Strict requirement: Every new registration receives the STUDENT role by default.
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    'STUDENT'
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

-- 3. PROFILE SECURITY & ROLE-ESCALATION PREVENTION
CREATE OR REPLACE FUNCTION public.protect_profile_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  -- Determine whether caller has administrator privileges.
  -- When auth.uid() IS NULL and role claim is not anon/authenticated, the operation
  -- originates from a trusted server/service_role/migration context.
  IF auth.uid() IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') NOT IN ('anon', 'authenticated') THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'ADMIN'
    ) INTO caller_is_admin;
  END IF;

  -- Defense 1: Strictly prevent self-promotion to ADMIN
  IF NEW.role != OLD.role AND NOT caller_is_admin THEN
    RAISE EXCEPTION 'Privilege Escalation Blocked: Unauthorized modification of user role.';
  END IF;

  -- Defense 2: Prevent non-admins from changing protected profile fields
  IF NOT caller_is_admin THEN
    IF NEW.id != OLD.id THEN
      RAISE EXCEPTION 'Security Violation: Profile ID is immutable.';
    END IF;
    IF NEW.email != OLD.email THEN
      RAISE EXCEPTION 'Security Violation: Email address must be updated through auth verification.';
    END IF;
    IF NEW.created_at != OLD.created_at THEN
      NEW.created_at := OLD.created_at;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_protect_profile_security ON public.profiles;
CREATE TRIGGER tr_protect_profile_security
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.protect_profile_security();

-- 4. ISSUE INTEGRITY DEFENSE TRIGGER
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
      WHERE id = auth.uid() AND role = 'ADMIN'
    ) INTO caller_is_admin;
  END IF;

  -- If caller is admin, allow mutation and update timestamp
  IF caller_is_admin THEN
    IF NEW.status = 'RESOLVED' AND OLD.status != 'RESOLVED' AND NEW.resolved_at IS NULL THEN
      NEW.resolved_at := NOW();
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  -- If caller is NOT admin, only legitimate action is student reopening an eligible resolved report
  IF auth.uid() = OLD.reporter_id THEN
    IF OLD.status = 'RESOLVED' AND NEW.status = 'REOPENED' THEN
      -- Student must provide justification
      IF NEW.reopened_reason IS NULL OR char_length(trim(NEW.reopened_reason)) < 5 THEN
        RAISE EXCEPTION 'A detailed justification (minimum 5 characters) is required to reopen a resolved report.';
      END IF;

      -- Check eligibility window (7 days from resolution)
      IF OLD.resolved_at IS NOT NULL AND (NOW() - OLD.resolved_at) > INTERVAL '7 days' THEN
        RAISE EXCEPTION 'Reopen Window Expired: Reports may only be reopened within 7 days of resolution.';
      END IF;

      -- Guard against student tampering with administrative/structural fields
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
      RAISE EXCEPTION 'Unauthorized: Students can only transition their own resolved tickets to REOPENED.';
    END IF;
  END IF;

  RAISE EXCEPTION 'Unauthorized: Only campus administrators may update this issue.';
END;
$$;

DROP TRIGGER IF EXISTS tr_protect_issue_integrity ON public.issues;
CREATE TRIGGER tr_protect_issue_integrity
BEFORE UPDATE ON public.issues
FOR EACH ROW
EXECUTE FUNCTION public.protect_issue_integrity();

-- 5. AUTOMATED AUDIT TRAIL & NOTIFICATION DISPATCH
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
BEGIN
  -- Handle INSERT: Log creation in issue_updates
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.issue_updates (
      issue_id,
      author_id,
      previous_status,
      new_status,
      update_type,
      comment
    ) VALUES (
      NEW.id,
      NEW.reporter_id,
      NULL,
      NEW.status,
      'STATUS_CHANGE',
      'Issue submitted and registered under ' || NEW.ticket_number
    );
    RETURN NEW;
  END IF;

  -- Handle UPDATE: Status transitions
  IF TG_OP = 'UPDATE' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.issue_updates (
      issue_id,
      author_id,
      previous_status,
      new_status,
      update_type,
      comment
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
        ELSE 'Status transitioned from ' || OLD.status::TEXT || ' to ' || NEW.status::TEXT
      END
    );

    -- Notify Student Reporter upon state changes
    IF NEW.status = 'ACKNOWLEDGED' THEN
      notif_title := 'Report Acknowledged';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been verified by facilities administration.';
    ELSIF NEW.status = 'IN_PROGRESS' THEN
      notif_title := 'Maintenance In Progress';
      notif_msg := 'Field technicians have commenced repair work on ticket ' || NEW.ticket_number || '.';
    ELSIF NEW.status = 'RESOLVED' THEN
      notif_title := 'Issue Resolved';
      notif_msg := 'Work on ticket ' || NEW.ticket_number || ' is complete. You have 7 days to verify the resolution.';
      notif_type := 'ISSUE_RESOLVED';
    ELSIF NEW.status = 'REJECTED' THEN
      notif_title := 'Report Status Updated';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been closed: ' || COALESCE(NEW.resolution_notes, 'Non-actionable');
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

  -- Handle UPDATE: Department or Assignee Changes
  IF TG_OP = 'UPDATE' AND (
    OLD.assigned_department IS DISTINCT FROM NEW.assigned_department OR
    OLD.assigned_to_name IS DISTINCT FROM NEW.assigned_to_name
  ) THEN
    IF NEW.assigned_department IS NOT NULL OR NEW.assigned_to_name IS NOT NULL THEN
      INSERT INTO public.issue_updates (
        issue_id,
        author_id,
        previous_status,
        new_status,
        update_type,
        comment
      ) VALUES (
        NEW.id,
        COALESCE(current_actor, NEW.reporter_id),
        NEW.status,
        NEW.status,
        'ASSIGNMENT',
        'Assigned to department: ' || COALESCE(NEW.assigned_department, 'General Facilities') ||
        CASE WHEN NEW.assigned_to_name IS NOT NULL THEN ' (Lead: ' || NEW.assigned_to_name || ')' ELSE '' END
      );

      INSERT INTO public.notifications (user_id, issue_id, title, message, type)
      VALUES (
        NEW.reporter_id,
        NEW.id,
        'Maintenance Assigned',
        'Ticket ' || NEW.ticket_number || ' has been assigned to ' || COALESCE(NEW.assigned_department, 'maintenance staff') || '.',
        'NEW_ASSIGNMENT'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_log_issue_lifecycle ON public.issues;
CREATE TRIGGER tr_log_issue_lifecycle
AFTER INSERT OR UPDATE ON public.issues
FOR EACH ROW
EXECUTE FUNCTION public.log_issue_lifecycle_update();

-- 6. IMMUTABLE AUDIT TRAIL PROTECTION
CREATE OR REPLACE FUNCTION public.prevent_audit_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Security Policy: Audit history entries in issue_updates are permanently immutable.';
END;
$$;

DROP TRIGGER IF EXISTS tr_prevent_audit_tampering ON public.issue_updates;
CREATE TRIGGER tr_prevent_audit_tampering
BEFORE UPDATE OR DELETE ON public.issue_updates
FOR EACH ROW
EXECUTE FUNCTION public.prevent_audit_tampering();
