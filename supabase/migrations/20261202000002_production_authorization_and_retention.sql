-- CampusFix Migration: Production authorization, lifecycle, retention and abuse hardening
--
-- Prerequisites: migrations 20261130000001 through 20261202000001 must be present.
-- This is a forward-only corrective migration. It intentionally does not replay Migration 01.
-- Run only after the read-only production preflight reports no unresolved schema conflicts.

-- 1. Trusted execution context: validate both PostgREST claim formats and fail closed.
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

    IF v_json_role IS NULL
       OR v_json_role NOT IN ('anon', 'authenticated', 'service_role') THEN
      RETURN FALSE;
    END IF;
  END IF;

  -- Two claim representations must agree whenever both are supplied.
  IF v_legacy_role IS NOT NULL AND v_json_role IS NOT NULL
     AND v_legacy_role IS DISTINCT FROM v_json_role THEN
    RETURN FALSE;
  END IF;

  IF auth.uid() IS NULL
     AND COALESCE(v_legacy_role, v_json_role) = 'service_role' THEN
    RETURN TRUE;
  END IF;

  -- Direct maintenance is trusted only for a privileged non-PostgREST SQL session.
  IF auth.uid() IS NULL AND v_legacy_role IS NULL AND v_claims_raw IS NULL THEN
    RETURN session_user IN ('postgres', 'supabase_admin')
      OR EXISTS (
        SELECT 1
        FROM pg_catalog.pg_roles
        WHERE rolname = session_user AND rolsuper
      );
  END IF;

  RETURN FALSE;
END;
$$;

-- 2. Authoritative eligibility check. Auth state is read from auth.users, never JWT metadata.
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
      FROM public.profiles AS p
      JOIN auth.users AS u ON u.id = p.id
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
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid()
        AND role = 'ADMIN'
        AND is_active IS TRUE
    );
$$;

-- 3. Apply eligibility to every application-facing RLS policy. Triggers and trusted
-- SECURITY DEFINER functions continue to operate under their database owner.
ALTER POLICY "profiles_select_policy" ON public.profiles
  TO authenticated
  USING (public.is_current_user_active_verified() AND (auth.uid() = id OR public.is_admin()));
ALTER POLICY "profiles_update_policy" ON public.profiles
  TO authenticated
  USING (public.is_current_user_active_verified() AND (auth.uid() = id OR public.is_admin()))
  WITH CHECK (public.is_current_user_active_verified() AND (auth.uid() = id OR public.is_admin()));
ALTER POLICY "profiles_insert_policy" ON public.profiles
  TO authenticated
  WITH CHECK (public.is_admin());

ALTER POLICY "issues_select_policy" ON public.issues
  TO authenticated
  USING (public.is_current_user_active_verified() AND (auth.uid() = reporter_id OR public.is_admin()));
ALTER POLICY "issues_insert_policy" ON public.issues
  TO authenticated
  WITH CHECK (
    public.is_current_user_active_verified()
    AND auth.uid() = reporter_id
    AND (status = 'REPORTED' OR public.is_admin())
    AND (assigned_department IS NULL OR public.is_admin())
    AND (assigned_to_name IS NULL OR public.is_admin())
    AND (resolution_notes IS NULL OR public.is_admin())
  );
ALTER POLICY "issues_update_policy" ON public.issues
  TO authenticated
  USING (
    public.is_current_user_active_verified()
    AND (public.is_admin() OR (auth.uid() = reporter_id AND status IN ('RESOLVED', 'REPORTED')))
  )
  WITH CHECK (
    public.is_current_user_active_verified()
    AND (public.is_admin() OR (auth.uid() = reporter_id AND status IN ('REOPENED', 'REPORTED')))
  );
-- Preserve the existing policy object for an auditable migration trail while denying all deletes.
ALTER POLICY "issues_delete_policy" ON public.issues TO authenticated USING (FALSE);

ALTER POLICY "assignments_select_policy" ON public.assignments
  TO authenticated
  USING (
    public.is_current_user_active_verified()
    AND (public.is_admin() OR EXISTS (
      SELECT 1 FROM public.issues
      WHERE issues.id = assignments.issue_id AND issues.reporter_id = auth.uid()
    ))
  );
ALTER POLICY "assignments_admin_manage_policy" ON public.assignments
  TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

ALTER POLICY "updates_select_policy" ON public.issue_updates
  TO authenticated
  USING (
    public.is_current_user_active_verified()
    AND (public.is_admin() OR (
      is_internal IS FALSE AND EXISTS (
        SELECT 1 FROM public.issues
        WHERE issues.id = issue_updates.issue_id AND issues.reporter_id = auth.uid()
      )
    ))
  );
-- Audit rows may only be inserted by trusted SECURITY DEFINER trigger/functions.
ALTER POLICY "updates_insert_policy" ON public.issue_updates TO authenticated WITH CHECK (FALSE);

ALTER POLICY "groups_admin_policy" ON public.issue_groups
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
ALTER POLICY "group_members_admin_policy" ON public.issue_group_members
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

ALTER POLICY "notifications_select_policy" ON public.notifications
  TO authenticated USING (public.is_current_user_active_verified() AND auth.uid() = user_id);
ALTER POLICY "notifications_update_policy" ON public.notifications
  TO authenticated
  USING (public.is_current_user_active_verified() AND auth.uid() = user_id)
  WITH CHECK (public.is_current_user_active_verified() AND auth.uid() = user_id);
ALTER POLICY "notifications_delete_policy" ON public.notifications
  TO authenticated USING (public.is_current_user_active_verified() AND auth.uid() = user_id);
ALTER POLICY "notifications_insert_policy" ON public.notifications
  TO authenticated WITH CHECK (public.is_admin());

ALTER POLICY "categories_select_policy" ON public.categories
  TO authenticated USING (public.is_current_user_active_verified() AND (is_active IS TRUE OR public.is_admin()));
ALTER POLICY "categories_admin_manage_policy" ON public.categories
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
ALTER POLICY "locations_select_policy" ON public.campus_locations
  TO authenticated USING (public.is_current_user_active_verified() AND (is_active IS TRUE OR public.is_admin()));
ALTER POLICY "locations_admin_manage_policy" ON public.campus_locations
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 4. Preserve actor semantics for system-generated events without pretending that a reporter acted.
ALTER TABLE public.issue_updates
  ALTER COLUMN author_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS actor_context TEXT NOT NULL DEFAULT 'USER'
    CHECK (actor_context IN ('USER', 'SYSTEM_SERVICE'));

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

CREATE OR REPLACE FUNCTION public.protect_issue_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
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
        RAISE EXCEPTION 'A detailed justification (minimum 5 characters) is required to reopen a resolved report.' USING ERRCODE = 'check_violation';
      END IF;
      IF OLD.resolved_at IS NULL OR clock_timestamp() - OLD.resolved_at > INTERVAL '7 days' THEN
        RAISE EXCEPTION 'Reopen window expired: reports may only be reopened within 7 days of resolution.' USING ERRCODE = 'check_violation';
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
     AND NOT EXISTS (SELECT 1 FROM public.categories WHERE code = NEW.category AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'Issue category must reference an active category.' USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF caller_is_admin THEN
    PERFORM public.assert_issue_attachment_paths(NEW.id, NEW.photo_urls, 3);
    PERFORM public.assert_issue_attachment_paths(NEW.id, NEW.resolution_photo_urls, 5);
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
  END IF;

  IF auth.uid() = OLD.reporter_id AND public.is_current_user_active_verified() THEN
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
       NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Tampering blocked: students cannot modify protected issue fields.' USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF OLD.status = 'REPORTED' AND NEW.status = 'REPORTED'
       AND NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
      IF NOT (COALESCE(OLD.photo_urls, '{}'::TEXT[]) <@ COALESCE(NEW.photo_urls, '{}'::TEXT[])) THEN
        RAISE EXCEPTION 'Attachment references are append-only for students.' USING ERRCODE = 'insufficient_privilege';
      END IF;
      PERFORM public.assert_issue_attachment_paths(NEW.id, NEW.photo_urls, 3);
      NEW.updated_at := clock_timestamp();
      RETURN NEW;
    END IF;

    IF OLD.status = 'RESOLVED' AND NEW.status = 'REOPENED' THEN
      IF NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
        RAISE EXCEPTION 'Defect attachments cannot be modified during reopen.' USING ERRCODE = 'insufficient_privilege';
      END IF;
      NEW.updated_at := clock_timestamp();
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'Unauthorized issue mutation.' USING ERRCODE = 'insufficient_privilege';
END;
$$;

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
    INSERT INTO public.issue_updates (issue_id, author_id, previous_status, new_status, update_type, comment, is_internal, actor_context)
    VALUES (NEW.id, NEW.reporter_id, NULL, NEW.status, 'STATUS_CHANGE',
      'Issue submitted and registered under ' || NEW.ticket_number, FALSE, 'USER');
    RETURN NEW;
  END IF;

  dept_or_lead_changed := (
    OLD.assigned_department IS DISTINCT FROM NEW.assigned_department OR
    OLD.assigned_to_name IS DISTINCT FROM NEW.assigned_to_name
  ) AND (NEW.assigned_department IS NOT NULL OR NEW.assigned_to_name IS NOT NULL);

  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.issue_updates (issue_id, author_id, previous_status, new_status, update_type, comment, is_internal, actor_context)
    VALUES (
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
      notif_title := 'Maintenance Assigned'; notif_type := 'NEW_ASSIGNMENT';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been assigned to ' || COALESCE(NEW.assigned_department, 'the maintenance unit') || '.';
    ELSIF NEW.status = 'IN_PROGRESS' THEN
      notif_title := 'Maintenance In Progress';
      notif_msg := 'Repair work has commenced on ticket ' || NEW.ticket_number || '.';
    ELSIF NEW.status = 'RESOLVED' THEN
      notif_title := 'Issue Resolved'; notif_type := 'ISSUE_RESOLVED';
      notif_msg := 'Work on ticket ' || NEW.ticket_number || ' is complete. You have 7 days to verify the resolution.';
    ELSIF NEW.status = 'REJECTED' THEN
      notif_title := 'Report Closed';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' was closed: ' || NEW.resolution_notes;
    ELSIF NEW.status = 'REOPENED' THEN
      notif_title := 'Report Reopened'; notif_type := 'REOPENED';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been reopened for additional inspection.';
    END IF;

    IF notif_title IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, issue_id, title, message, type)
      VALUES (NEW.reporter_id, NEW.id, notif_title, notif_msg, notif_type);
    END IF;
  END IF;

  IF dept_or_lead_changed THEN
    INSERT INTO public.issue_updates (issue_id, author_id, previous_status, new_status, update_type, comment, is_internal, actor_context)
    VALUES (NEW.id, v_actor, NEW.status, NEW.status, 'ASSIGNMENT',
      'Assigned to department: ' || COALESCE(NEW.assigned_department, 'General Facilities') ||
      CASE WHEN NEW.assigned_to_name IS NOT NULL THEN ' (Lead: ' || NEW.assigned_to_name || ')' ELSE '' END,
      FALSE, v_context);
    INSERT INTO public.notifications (user_id, issue_id, title, message, type)
    VALUES (NEW.reporter_id, NEW.id, 'Maintenance Assigned',
      'Ticket ' || NEW.ticket_number || ' has been assigned to ' || COALESCE(NEW.assigned_department, 'facilities team') || '.',
      'NEW_ASSIGNMENT');
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_issue_note(p_issue_id UUID, p_comment TEXT, p_is_internal BOOLEAN DEFAULT FALSE)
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
    RAISE EXCEPTION 'Only active, verified administrators may add issue notes.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF char_length(trim(COALESCE(p_comment, ''))) = 0 OR char_length(p_comment) > 2000 THEN
    RAISE EXCEPTION 'Issue note must contain 1 to 2000 characters.' USING ERRCODE = 'check_violation';
  END IF;
  SELECT * INTO v_issue FROM public.issues WHERE id = p_issue_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found.' USING ERRCODE = 'no_data_found';
  END IF;
  INSERT INTO public.issue_updates (issue_id, author_id, previous_status, new_status, update_type, comment, is_internal, actor_context)
  VALUES (v_issue.id, auth.uid(), v_issue.status, v_issue.status, 'NOTE', trim(p_comment), p_is_internal, 'USER')
  RETURNING * INTO v_note;
  RETURN v_note;
END;
$$;

-- 5. Notifications are recipient-owned state, not user-editable messages.
CREATE OR REPLACE FUNCTION public.protect_notification_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
BEGIN
  IF NOT public.is_current_user_active_verified() OR auth.uid() IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Only the active notification recipient may mark a notification read.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.issue_id IS DISTINCT FROM OLD.issue_id OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.message IS DISTINCT FROM OLD.message OR NEW.type IS DISTINCT FROM OLD.type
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

-- 6. Retention archive: direct deletes are denied above; this captures a private snapshot
-- if a privileged Auth-level cascade still deletes an issue through the historical FK.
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
    original_issue_id, reporter_id, issue_snapshot, audit_snapshot, deletion_actor_id, deletion_context
  ) VALUES (
    OLD.id,
    OLD.reporter_id,
    to_jsonb(OLD),
    COALESCE((SELECT jsonb_agg(to_jsonb(iu) ORDER BY iu.created_at) FROM public.issue_updates AS iu WHERE iu.issue_id = OLD.id), '[]'::jsonb),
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

-- Profile privilege changes are separately recorded, including service bootstrap operations.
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
      target_profile_id, actor_id, old_role, new_role, old_is_active, new_is_active, actor_context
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

-- 7. Exact private-object semantics. Students may append evidence only while their
-- own report is REPORTED; administrators retain approved operational access.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'issue_attachments_insert') THEN
    EXECUTE $policy$
      ALTER POLICY "issue_attachments_insert" ON storage.objects TO authenticated WITH CHECK (
        bucket_id = 'issue-attachments'
        AND name ~ '^issues/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[A-Za-z0-9._-]+$'
        AND position('..' IN name) = 0
        AND public.is_current_user_active_verified()
        AND (public.is_admin() OR EXISTS (
          SELECT 1 FROM public.issues
          WHERE issues.id::text = (storage.foldername(name))[2]
            AND issues.reporter_id = auth.uid()
            AND issues.status = 'REPORTED'
        ))
      )
    $policy$;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'issue_attachments_select') THEN
    EXECUTE $policy$
      ALTER POLICY "issue_attachments_select" ON storage.objects TO authenticated USING (
        bucket_id = 'issue-attachments'
        AND name ~ '^issues/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[A-Za-z0-9._-]+$'
        AND position('..' IN name) = 0
        AND public.is_current_user_active_verified()
        AND (public.is_admin() OR EXISTS (
          SELECT 1 FROM public.issues
          WHERE issues.id::text = (storage.foldername(name))[2] AND issues.reporter_id = auth.uid()
        ))
      )
    $policy$;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'issue_attachments_delete') THEN
    EXECUTE $policy$
      ALTER POLICY "issue_attachments_delete" ON storage.objects TO authenticated USING (
        bucket_id = 'issue-attachments'
        AND public.is_admin()
        AND name ~ '^issues/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[A-Za-z0-9._-]+$'
        AND position('..' IN name) = 0
      )
    $policy$;
  END IF;
END;
$$;

-- 8. Shared, database-backed fixed-window rate limits for serverless deployments.
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  subject_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('issue_create', 'attachment_upload', 'ai_triage', 'issue_reopen')),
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
  INSERT INTO public.api_rate_limits (subject_id, action, window_started_at, request_count)
  VALUES (auth.uid(), p_action, v_window, 1)
  ON CONFLICT (subject_id, action, window_started_at) DO UPDATE
  SET request_count = public.api_rate_limits.request_count + 1
  WHERE public.api_rate_limits.request_count < v_limit;
  RETURN FOUND;
END;
$$;

-- 9. Fixed function ownership, search paths and explicit least-privilege RPC surface.
ALTER FUNCTION public.is_trusted_service_context() OWNER TO postgres;
ALTER FUNCTION public.is_current_user_active_verified() OWNER TO postgres;
ALTER FUNCTION public.is_admin() OWNER TO postgres;
ALTER FUNCTION public.is_valid_issue_transition(public.issue_status, public.issue_status) OWNER TO postgres;
ALTER FUNCTION public.assert_issue_attachment_paths(UUID, TEXT[], INTEGER) OWNER TO postgres;
ALTER FUNCTION public.protect_issue_integrity() OWNER TO postgres;
ALTER FUNCTION public.log_issue_lifecycle_update() OWNER TO postgres;
ALTER FUNCTION public.add_issue_note(UUID, TEXT, BOOLEAN) OWNER TO postgres;
ALTER FUNCTION public.protect_notification_integrity() OWNER TO postgres;
ALTER FUNCTION public.archive_issue_before_delete() OWNER TO postgres;
ALTER FUNCTION public.log_profile_security_change() OWNER TO postgres;
ALTER FUNCTION public.consume_api_rate_limit(TEXT) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.is_trusted_service_context() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_trusted_service_context() TO service_role;
REVOKE ALL ON FUNCTION public.is_current_user_active_verified() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_active_verified() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_valid_issue_transition(public.issue_status, public.issue_status) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_issue_attachment_paths(UUID, TEXT[], INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_issue_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_issue_lifecycle_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_notification_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.archive_issue_before_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_profile_security_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.add_issue_note(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_issue_note(UUID, TEXT, BOOLEAN) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.consume_api_rate_limit(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(TEXT) TO authenticated, service_role;

REVOKE ALL ON TABLE public.retained_issue_archives, public.profile_security_audit, public.api_rate_limits FROM PUBLIC, anon, authenticated;
