-- Tenant-scoped complaint lifecycle. Requires the coordinated application changes.
BEGIN;

CREATE OR REPLACE FUNCTION public.protect_profile_insert_security() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() AND (NEW.role IS DISTINCT FROM 'STUDENT' OR NEW.is_active IS DISTINCT FROM true) THEN
    RAISE EXCEPTION 'Privileged profiles require trusted provisioning' USING ERRCODE='insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.protect_issue_insert_integrity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    IF NEW.reporter_id IS DISTINCT FROM auth.uid() OR NOT public.has_active_organisation_membership(NEW.organisation_id)
       OR NEW.status IS DISTINCT FROM 'REPORTED' OR NEW.assigned_department IS NOT NULL OR NEW.assigned_to_name IS NOT NULL
       OR NEW.resolution_notes IS NOT NULL OR coalesce(array_length(NEW.resolution_photo_urls,1),0)>0 OR NEW.resolved_at IS NOT NULL
       OR NEW.reopened_at IS NOT NULL OR NEW.reopened_reason IS NOT NULL OR NEW.ai_suggested_category IS NOT NULL
       OR NEW.ai_suggested_priority IS NOT NULL OR NEW.ai_summary IS NOT NULL OR NEW.ai_suggested_department IS NOT NULL
       OR NEW.ai_status IS DISTINCT FROM 'PENDING' OR coalesce(array_length(NEW.photo_urls,1),0)>0 THEN
      RAISE EXCEPTION 'Invalid tenant issue submission' USING ERRCODE='insufficient_privilege';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.organisation_id=NEW.organisation_id AND c.code=NEW.category AND c.is_active) THEN
      RAISE EXCEPTION 'Invalid tenant category' USING ERRCODE='foreign_key_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.protect_transition_organisation_id() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    IF TG_OP='INSERT' AND NEW.organisation_id IS NOT NULL THEN
      IF TG_TABLE_NAME='issues' THEN
        IF NEW.reporter_id IS DISTINCT FROM auth.uid() OR NOT public.has_active_organisation_membership(NEW.organisation_id) THEN
          RAISE EXCEPTION 'Tenant ownership is not client assignable' USING ERRCODE='insufficient_privilege';
        END IF;
      ELSIF TG_TABLE_NAME IN ('categories','campus_locations','assignments','issue_groups','issue_group_members') THEN
        IF NOT public.is_organisation_admin(NEW.organisation_id) THEN
          RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege';
        END IF;
      ELSE
        RAISE EXCEPTION 'Tenant ownership is not client assignable' USING ERRCODE='insufficient_privilege';
      END IF;
    ELSIF TG_OP='UPDATE' AND NEW.organisation_id IS DISTINCT FROM OLD.organisation_id THEN
      RAISE EXCEPTION 'Tenant ownership is immutable for browser sessions' USING ERRCODE='insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- Child ownership is derived from the authoritative parent, never from the caller.
CREATE FUNCTION public.stamp_issue_child_organisation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_organisation uuid; v_issue_organisation uuid;
BEGIN
  IF TG_TABLE_NAME = 'issue_groups' THEN
    SELECT organisation_id INTO v_organisation FROM public.issues WHERE id = NEW.primary_issue_id;
  ELSIF TG_TABLE_NAME = 'issue_group_members' THEN
    SELECT organisation_id INTO v_organisation FROM public.issue_groups WHERE id = NEW.group_id;
    SELECT organisation_id INTO v_issue_organisation FROM public.issues WHERE id = NEW.issue_id;
    IF v_issue_organisation IS DISTINCT FROM v_organisation THEN
      RAISE EXCEPTION 'Group and issue must belong to the same organisation' USING ERRCODE='foreign_key_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'notifications' AND NEW.issue_id IS NULL THEN
    v_organisation := NEW.organisation_id;
  ELSE
    SELECT organisation_id INTO v_organisation FROM public.issues WHERE id = NEW.issue_id;
  END IF;
  IF v_organisation IS NULL OR (NEW.organisation_id IS NOT NULL AND NEW.organisation_id IS DISTINCT FROM v_organisation) THEN
    RAISE EXCEPTION 'Valid parent organisation required' USING ERRCODE='foreign_key_violation';
  END IF;
  IF TG_TABLE_NAME = 'notifications' THEN
    IF NOT EXISTS (SELECT 1 FROM public.organisation_memberships m WHERE m.organisation_id=v_organisation AND m.user_id=NEW.user_id) THEN
      RAISE EXCEPTION 'Notification recipient must belong to the organisation' USING ERRCODE='foreign_key_violation';
    END IF;
  END IF;
  NEW.organisation_id := v_organisation;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.stamp_issue_child_organisation() FROM PUBLIC, anon, authenticated;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['assignments','issue_updates','issue_groups','issue_group_members','notifications'] LOOP
    EXECUTE format('CREATE TRIGGER tr_stamp_issue_child_organisation BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.stamp_issue_child_organisation()',t);
  END LOOP;
END $$;

-- Unknown historical ownership is never guessed. Reconcile or quarantine it
-- in a separately reviewed migration before this constraint can be applied.
DO $$ DECLARE t text; v_unowned boolean; BEGIN
  FOREACH t IN ARRAY ARRAY['assignments','issue_updates','issue_groups','issue_group_members','notifications','campus_locations','ticket_counters'] LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE organisation_id IS NULL)',t) INTO v_unowned;
    IF v_unowned THEN RAISE EXCEPTION 'Unowned rows in % require reviewed reconciliation',t; END IF;
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN organisation_id SET NOT NULL',t);
  END LOOP;
END $$;

ALTER POLICY issues_select_policy ON public.issues TO authenticated
USING (public.has_active_organisation_membership(organisation_id) AND (reporter_id=auth.uid() OR public.is_organisation_admin(organisation_id)));
ALTER POLICY issues_insert_policy ON public.issues TO authenticated
WITH CHECK (public.has_active_organisation_membership(organisation_id) AND reporter_id=auth.uid() AND status='REPORTED');
ALTER POLICY categories_select_policy ON public.categories TO authenticated
USING (public.has_active_organisation_membership(organisation_id) AND (is_active IS TRUE OR public.is_organisation_admin(organisation_id)));
ALTER POLICY categories_admin_manage_policy ON public.categories TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));
ALTER POLICY locations_select_policy ON public.campus_locations TO authenticated
USING (public.has_active_organisation_membership(organisation_id) AND (is_active IS TRUE OR public.is_organisation_admin(organisation_id)));
ALTER POLICY locations_admin_manage_policy ON public.campus_locations TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));
ALTER POLICY issues_update_policy ON public.issues TO authenticated
USING (public.has_active_organisation_membership(organisation_id) AND (public.is_organisation_admin(organisation_id) OR (reporter_id=auth.uid() AND status IN ('RESOLVED','REPORTED'))))
WITH CHECK (public.has_active_organisation_membership(organisation_id) AND (public.is_organisation_admin(organisation_id) OR (reporter_id=auth.uid() AND status IN ('REOPENED','REPORTED'))));
DROP POLICY issues_tenant_update_guard ON public.issues;
CREATE POLICY issues_tenant_update_guard ON public.issues AS RESTRICTIVE FOR UPDATE TO authenticated
USING (public.has_active_organisation_membership(organisation_id) AND (reporter_id=auth.uid() OR public.is_organisation_admin(organisation_id)))
WITH CHECK (public.has_active_organisation_membership(organisation_id) AND (reporter_id=auth.uid() OR public.is_organisation_admin(organisation_id)));

ALTER POLICY assignments_select_policy ON public.assignments TO authenticated USING (
  public.has_active_organisation_membership(organisation_id) AND EXISTS (
    SELECT 1 FROM public.issues i WHERE i.id=issue_id AND i.organisation_id=assignments.organisation_id
      AND (i.reporter_id=auth.uid() OR public.is_organisation_admin(i.organisation_id))));
ALTER POLICY assignments_admin_manage_policy ON public.assignments TO authenticated USING (false) WITH CHECK (false);
CREATE POLICY assignments_tenant_insert ON public.assignments FOR INSERT TO authenticated
WITH CHECK (assigned_by=auth.uid() AND public.is_organisation_admin(organisation_id));
ALTER POLICY updates_select_policy ON public.issue_updates TO authenticated USING (
  public.has_active_organisation_membership(organisation_id) AND EXISTS (
    SELECT 1 FROM public.issues i WHERE i.id=issue_id AND i.organisation_id=issue_updates.organisation_id
      AND (public.is_organisation_admin(i.organisation_id) OR (i.reporter_id=auth.uid() AND issue_updates.is_internal IS FALSE))));
ALTER POLICY groups_admin_policy ON public.issue_groups TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));
ALTER POLICY group_members_admin_policy ON public.issue_group_members TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));
ALTER POLICY notifications_select_policy ON public.notifications TO authenticated
USING (auth.uid()=user_id AND public.has_active_organisation_membership(organisation_id));
ALTER POLICY notifications_update_policy ON public.notifications TO authenticated
USING (auth.uid()=user_id AND public.has_active_organisation_membership(organisation_id))
WITH CHECK (auth.uid()=user_id AND public.has_active_organisation_membership(organisation_id));
ALTER POLICY notifications_delete_policy ON public.notifications TO authenticated
USING (auth.uid()=user_id AND public.has_active_organisation_membership(organisation_id));
-- Notification content is emitted by controlled lifecycle triggers.
ALTER POLICY notifications_insert_policy ON public.notifications TO authenticated WITH CHECK (false);

CREATE FUNCTION public.can_admin_view_profile(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT EXISTS (SELECT 1 FROM public.organisation_memberships m
    WHERE m.user_id=p_user_id AND public.is_organisation_admin(m.organisation_id));
$$;
REVOKE ALL ON FUNCTION public.can_admin_view_profile(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.can_admin_view_profile(uuid) TO authenticated;
ALTER POLICY profiles_select_policy ON public.profiles TO authenticated
USING (public.is_current_user_active_verified() AND (id=auth.uid() OR public.can_admin_view_profile(id)));
ALTER POLICY profiles_update_policy ON public.profiles TO authenticated
USING (public.is_current_user_active_verified() AND id=auth.uid())
WITH CHECK (public.is_current_user_active_verified() AND id=auth.uid());
ALTER POLICY profiles_insert_policy ON public.profiles TO authenticated WITH CHECK (false);
CREATE OR REPLACE FUNCTION public.protect_profile_security() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() AND (
    NEW.id IS DISTINCT FROM OLD.id OR NEW.email IS DISTINCT FROM OLD.email OR
    NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active OR
    NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN RAISE EXCEPTION 'Protected profile fields require trusted provisioning' USING ERRCODE='insufficient_privilege'; END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $$;

-- The legacy invitation workflow grants global profile roles. Retire its
-- service-role entry points on both schemas, including installations where
-- the optional legacy invitation migration was never applied.
DO $$ DECLARE f regprocedure; BEGIN
  FOREACH f IN ARRAY ARRAY[
    to_regprocedure('public.create_admin_invitation(text,text,uuid,text)'),
    to_regprocedure('public.attach_admin_invitation_user(uuid,uuid,uuid)'),
    to_regprocedure('public.refresh_admin_invitation_statuses(uuid)'),
    to_regprocedure('public.revoke_admin_invitation(uuid,uuid)'),
    to_regprocedure('public.accept_admin_invitation(text,uuid)')
  ] LOOP
    IF f IS NOT NULL THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role',f); END IF;
  END LOOP;
  IF to_regclass('public.admin_invitations') IS NOT NULL THEN
    REVOKE ALL ON TABLE public.admin_invitations FROM PUBLIC, anon, authenticated, service_role;
  END IF;
END $$;

-- The restrictive storage guards added in 08 still apply to these grants.
CREATE POLICY issue_objects_tenant_admin_read ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='issue-attachments' AND EXISTS (SELECT 1 FROM public.issues i
  WHERE i.id::text=(storage.foldername(name))[2] AND public.is_organisation_admin(i.organisation_id)));
CREATE POLICY issue_objects_tenant_admin_insert ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id='issue-attachments' AND EXISTS (SELECT 1 FROM public.issues i
  WHERE i.id::text=(storage.foldername(name))[2] AND public.is_organisation_admin(i.organisation_id)));

CREATE OR REPLACE FUNCTION public.add_issue_note(p_issue_id uuid,p_comment text,p_is_internal boolean DEFAULT false)
RETURNS public.issue_updates LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth AS $$
DECLARE v_issue public.issues; v_note public.issue_updates;
BEGIN
  SELECT * INTO v_issue FROM public.issues WHERE id=p_issue_id;
  IF NOT FOUND OR NOT public.is_organisation_admin(v_issue.organisation_id) THEN
    RAISE EXCEPTION 'Issue unavailable' USING ERRCODE='insufficient_privilege';
  END IF;
  IF char_length(trim(coalesce(p_comment,'')))=0 OR char_length(p_comment)>2000 THEN
    RAISE EXCEPTION 'Issue note must contain 1 to 2000 characters' USING ERRCODE='check_violation';
  END IF;
  INSERT INTO public.issue_updates(issue_id,author_id,previous_status,new_status,update_type,comment,is_internal,actor_context)
  VALUES(v_issue.id,auth.uid(),v_issue.status,v_issue.status,'NOTE',trim(p_comment),p_is_internal,'USER') RETURNING * INTO v_note;
  RETURN v_note;
END $$;

-- The issue mutation, assignment history and optional note commit together.
CREATE FUNCTION public.update_tenant_issue(
  p_issue_id uuid, p_organisation_id uuid, p_changes jsonb,
  p_comment text DEFAULT NULL, p_is_internal boolean DEFAULT false,
  p_assigned_contact text DEFAULT NULL, p_assignment_notes text DEFAULT NULL
) RETURNS public.issues LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_old public.issues; v_new public.issues;
BEGIN
  IF NOT public.is_organisation_admin(p_organisation_id) THEN
    RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege';
  END IF;
  IF jsonb_typeof(p_changes) IS DISTINCT FROM 'object' OR EXISTS (
    SELECT 1 FROM jsonb_object_keys(p_changes) AS k
    WHERE k NOT IN ('status','priority','category','assigned_department','assigned_to_name','resolution_notes','resolution_photo_urls','ai_status')
  ) THEN RAISE EXCEPTION 'Invalid issue changes' USING ERRCODE='check_violation'; END IF;
  IF p_changes ? 'ai_status' AND p_changes->>'ai_status' IS DISTINCT FROM 'OVERRIDDEN' THEN
    RAISE EXCEPTION 'Invalid AI status change' USING ERRCODE='check_violation';
  END IF;
  SELECT * INTO v_old FROM public.issues WHERE id=p_issue_id AND organisation_id=p_organisation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Issue unavailable' USING ERRCODE='insufficient_privilege'; END IF;
  IF p_changes <> '{}'::jsonb THEN
    UPDATE public.issues SET
      status=CASE WHEN p_changes ? 'status' THEN (p_changes->>'status')::public.issue_status ELSE status END,
      priority=CASE WHEN p_changes ? 'priority' THEN (p_changes->>'priority')::public.issue_priority ELSE priority END,
      category=CASE WHEN p_changes ? 'category' THEN p_changes->>'category' ELSE category END,
      assigned_department=CASE WHEN p_changes ? 'assigned_department' THEN p_changes->>'assigned_department' ELSE assigned_department END,
      assigned_to_name=CASE WHEN p_changes ? 'assigned_to_name' THEN p_changes->>'assigned_to_name' ELSE assigned_to_name END,
      resolution_notes=CASE WHEN p_changes ? 'resolution_notes' THEN p_changes->>'resolution_notes' ELSE resolution_notes END,
      resolution_photo_urls=CASE WHEN p_changes ? 'resolution_photo_urls' THEN ARRAY(SELECT jsonb_array_elements_text(p_changes->'resolution_photo_urls')) ELSE resolution_photo_urls END,
      ai_status=CASE WHEN p_changes ? 'ai_status' THEN p_changes->>'ai_status' ELSE ai_status END
    WHERE id=p_issue_id AND organisation_id=p_organisation_id RETURNING * INTO v_new;
  ELSE v_new:=v_old; END IF;
  IF (v_new.assigned_department IS DISTINCT FROM v_old.assigned_department OR v_new.assigned_to_name IS DISTINCT FROM v_old.assigned_to_name)
     AND (v_new.assigned_department IS NOT NULL OR v_new.assigned_to_name IS NOT NULL) THEN
    INSERT INTO public.assignments(issue_id,organisation_id,department,assigned_person_name,assigned_person_contact,assigned_by,notes)
    VALUES(v_new.id,p_organisation_id,coalesce(v_new.assigned_department,'General Facilities Maintenance'),v_new.assigned_to_name,p_assigned_contact,auth.uid(),p_assignment_notes);
  END IF;
  IF nullif(trim(coalesce(p_comment,'')),'') IS NOT NULL THEN
    PERFORM public.add_issue_note(v_new.id,p_comment,p_is_internal);
  END IF;
  RETURN v_new;
END $$;
REVOKE ALL ON FUNCTION public.update_tenant_issue(uuid,uuid,jsonb,text,boolean,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.update_tenant_issue(uuid,uuid,jsonb,text,boolean,text,text) TO authenticated;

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
    OR (auth.uid() IS NOT NULL AND public.is_organisation_admin(OLD.organisation_id));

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
     AND NOT EXISTS (SELECT 1 FROM public.categories WHERE organisation_id = OLD.organisation_id AND code = NEW.category AND is_active IS TRUE) THEN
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
    INSERT INTO public.notifications(user_id,issue_id,title,message,type)
    VALUES(NEW.reporter_id,NEW.id,'Report submitted','Ticket ' || NEW.ticket_number || ' was submitted.','SYSTEM');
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

COMMIT;
