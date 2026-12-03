-- Tenant contact details and meaningful, opt-out issue notification preferences.
-- Existing notification and security events remain unconditional by default.
BEGIN;

CREATE FUNCTION public.get_organisation_contact(p_organisation_id uuid)
RETURNS TABLE(contact_email text,contact_phone text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.has_active_organisation_membership(p_organisation_id) THEN RAISE EXCEPTION 'Active tenant membership required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT CASE WHEN o.contact_info ? 'email' THEN CASE WHEN jsonb_typeof(o.contact_info->'email')='string' AND length(o.contact_info->>'email')<=254 AND o.contact_info->>'email' ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN o.contact_info->>'email' ELSE NULL END ELSE o.official_email END,
    CASE WHEN jsonb_typeof(o.contact_info->'phone')='string' AND length(o.contact_info->>'phone')<=40 AND o.contact_info->>'phone' ~ '^[0-9+(). -]+$' THEN o.contact_info->>'phone' ELSE NULL END
    FROM public.organisations o WHERE o.id=p_organisation_id;
END $$;
REVOKE ALL ON FUNCTION public.get_organisation_contact(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_organisation_contact(uuid) TO authenticated;

CREATE FUNCTION public.get_organisation_admin_settings_v3(p_organisation_id uuid)
RETURNS TABLE(name text,ticket_prefix text,ai_enabled boolean,student_registration_policy text,
  contact_email text,contact_phone text,notify_status_updates boolean,notify_assignment_updates boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT x.name,x.ticket_prefix,x.ai_enabled,x.student_registration_policy,
    CASE WHEN o.contact_info ? 'email' THEN CASE WHEN jsonb_typeof(o.contact_info->'email')='string' AND length(o.contact_info->>'email')<=254 AND o.contact_info->>'email' ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN o.contact_info->>'email' ELSE NULL END ELSE o.official_email END,
    CASE WHEN jsonb_typeof(o.contact_info->'phone')='string' AND length(o.contact_info->>'phone')<=40 AND o.contact_info->>'phone' ~ '^[0-9+(). -]+$' THEN o.contact_info->>'phone' ELSE NULL END,
    CASE WHEN jsonb_typeof(s.notification_preferences->'issue_status_updates')='boolean' THEN (s.notification_preferences->>'issue_status_updates')::boolean ELSE true END,
    CASE WHEN jsonb_typeof(s.notification_preferences->'assignment_updates')='boolean' THEN (s.notification_preferences->>'assignment_updates')::boolean ELSE true END
  FROM public.get_organisation_admin_settings_v2(p_organisation_id) x
    JOIN public.organisations o ON o.id=p_organisation_id
    JOIN public.organisation_settings s ON s.organisation_id=o.id;
END $$;

CREATE FUNCTION public.update_organisation_admin_settings_v3(p_organisation_id uuid,p_name text,p_ticket_prefix text,p_ai_enabled boolean,p_student_registration_policy text,p_extra jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_old jsonb; v_new jsonb; v_email text; v_phone text;
BEGIN
  IF jsonb_typeof(p_extra) IS DISTINCT FROM 'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_extra) k WHERE k NOT IN ('contact_email','contact_phone','notify_status_updates','notify_assignment_updates'))
     OR (p_extra ? 'contact_email' AND jsonb_typeof(p_extra->'contact_email') NOT IN ('string','null'))
     OR (p_extra ? 'contact_phone' AND jsonb_typeof(p_extra->'contact_phone') NOT IN ('string','null'))
     OR (p_extra ? 'notify_status_updates' AND jsonb_typeof(p_extra->'notify_status_updates') IS DISTINCT FROM 'boolean')
     OR (p_extra ? 'notify_assignment_updates' AND jsonb_typeof(p_extra->'notify_assignment_updates') IS DISTINCT FROM 'boolean') THEN
    RAISE EXCEPTION 'Invalid extra organisation settings' USING ERRCODE='check_violation';
  END IF;
  v_email:=nullif(trim(p_extra->>'contact_email'),''); v_phone:=nullif(trim(p_extra->>'contact_phone'),'');
  IF (v_email IS NOT NULL AND (length(v_email)>254 OR v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'))
     OR (v_phone IS NOT NULL AND (length(v_phone)>40 OR v_phone !~ '^[0-9+(). -]+$')) THEN
    RAISE EXCEPTION 'Invalid organisation contact details' USING ERRCODE='check_violation';
  END IF;
  -- The earlier audited settings function locks the organisation and rechecks
  -- the actor; all following writes remain in this same transaction.
  PERFORM public.update_organisation_admin_settings_v2(p_organisation_id,p_name,p_ticket_prefix,p_ai_enabled,p_student_registration_policy);
  SELECT jsonb_build_object('contact_email',CASE WHEN o.contact_info ? 'email' THEN CASE WHEN jsonb_typeof(o.contact_info->'email')='string' AND length(o.contact_info->>'email')<=254 AND o.contact_info->>'email' ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN o.contact_info->>'email' ELSE NULL END ELSE o.official_email END,
    'contact_email_configured',o.contact_info ? 'email',
    'contact_email_raw_type',jsonb_typeof(o.contact_info->'email'),
    'contact_email_raw',CASE WHEN jsonb_typeof(o.contact_info->'email')='string' AND length(o.contact_info->>'email')<=254 AND o.contact_info->>'email' ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN o.contact_info->'email' ELSE NULL END,
    'contact_phone',CASE WHEN jsonb_typeof(o.contact_info->'phone')='string' AND length(o.contact_info->>'phone')<=40 AND o.contact_info->>'phone' ~ '^[0-9+(). -]+$' THEN o.contact_info->'phone' ELSE NULL END,
    'contact_phone_configured',o.contact_info ? 'phone',
    'contact_phone_raw_type',jsonb_typeof(o.contact_info->'phone'),
    'contact_phone_raw',CASE WHEN jsonb_typeof(o.contact_info->'phone')='string' AND length(o.contact_info->>'phone')<=40 AND o.contact_info->>'phone' ~ '^[0-9+(). -]+$' THEN o.contact_info->'phone' ELSE NULL END,
    'notify_status_configured',s.notification_preferences ? 'issue_status_updates',
    'notify_status_raw_type',jsonb_typeof(s.notification_preferences->'issue_status_updates'),
    'notify_status_raw',CASE WHEN jsonb_typeof(s.notification_preferences->'issue_status_updates')='boolean' THEN s.notification_preferences->'issue_status_updates' ELSE NULL END,
    'notify_assignment_configured',s.notification_preferences ? 'assignment_updates',
    'notify_assignment_raw_type',jsonb_typeof(s.notification_preferences->'assignment_updates'),
    'notify_assignment_raw',CASE WHEN jsonb_typeof(s.notification_preferences->'assignment_updates')='boolean' THEN s.notification_preferences->'assignment_updates' ELSE NULL END,
    'notify_status_updates',CASE WHEN jsonb_typeof(s.notification_preferences->'issue_status_updates')='boolean' THEN (s.notification_preferences->>'issue_status_updates')::boolean ELSE true END,
    'notify_assignment_updates',CASE WHEN jsonb_typeof(s.notification_preferences->'assignment_updates')='boolean' THEN (s.notification_preferences->>'assignment_updates')::boolean ELSE true END)
    INTO v_old FROM public.organisations o JOIN public.organisation_settings s ON s.organisation_id=o.id WHERE o.id=p_organisation_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Organisation settings unavailable' USING ERRCODE='no_data_found'; END IF;
  IF p_extra ? 'contact_email' THEN UPDATE public.organisations SET contact_info=jsonb_set(contact_info,'{email}',coalesce(to_jsonb(v_email),'null'::jsonb),true),updated_at=clock_timestamp() WHERE id=p_organisation_id; END IF;
  IF p_extra ? 'contact_phone' THEN UPDATE public.organisations SET contact_info=CASE WHEN v_phone IS NULL THEN contact_info-'phone' ELSE jsonb_set(contact_info,'{phone}',to_jsonb(v_phone),true) END,updated_at=clock_timestamp() WHERE id=p_organisation_id; END IF;
  IF p_extra ? 'notify_status_updates' THEN UPDATE public.organisation_settings SET notification_preferences=jsonb_set(notification_preferences,'{issue_status_updates}',p_extra->'notify_status_updates',true),updated_at=clock_timestamp() WHERE organisation_id=p_organisation_id; END IF;
  IF p_extra ? 'notify_assignment_updates' THEN UPDATE public.organisation_settings SET notification_preferences=jsonb_set(notification_preferences,'{assignment_updates}',p_extra->'notify_assignment_updates',true),updated_at=clock_timestamp() WHERE organisation_id=p_organisation_id; END IF;
  SELECT jsonb_build_object('contact_email',CASE WHEN o.contact_info ? 'email' THEN CASE WHEN jsonb_typeof(o.contact_info->'email')='string' AND length(o.contact_info->>'email')<=254 AND o.contact_info->>'email' ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN o.contact_info->>'email' ELSE NULL END ELSE o.official_email END,
    'contact_email_configured',o.contact_info ? 'email',
    'contact_email_raw_type',jsonb_typeof(o.contact_info->'email'),
    'contact_email_raw',CASE WHEN jsonb_typeof(o.contact_info->'email')='string' AND length(o.contact_info->>'email')<=254 AND o.contact_info->>'email' ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN o.contact_info->'email' ELSE NULL END,
    'contact_phone',CASE WHEN jsonb_typeof(o.contact_info->'phone')='string' AND length(o.contact_info->>'phone')<=40 AND o.contact_info->>'phone' ~ '^[0-9+(). -]+$' THEN o.contact_info->'phone' ELSE NULL END,
    'contact_phone_configured',o.contact_info ? 'phone',
    'contact_phone_raw_type',jsonb_typeof(o.contact_info->'phone'),
    'contact_phone_raw',CASE WHEN jsonb_typeof(o.contact_info->'phone')='string' AND length(o.contact_info->>'phone')<=40 AND o.contact_info->>'phone' ~ '^[0-9+(). -]+$' THEN o.contact_info->'phone' ELSE NULL END,
    'notify_status_configured',s.notification_preferences ? 'issue_status_updates',
    'notify_status_raw_type',jsonb_typeof(s.notification_preferences->'issue_status_updates'),
    'notify_status_raw',CASE WHEN jsonb_typeof(s.notification_preferences->'issue_status_updates')='boolean' THEN s.notification_preferences->'issue_status_updates' ELSE NULL END,
    'notify_assignment_configured',s.notification_preferences ? 'assignment_updates',
    'notify_assignment_raw_type',jsonb_typeof(s.notification_preferences->'assignment_updates'),
    'notify_assignment_raw',CASE WHEN jsonb_typeof(s.notification_preferences->'assignment_updates')='boolean' THEN s.notification_preferences->'assignment_updates' ELSE NULL END,
    'notify_status_updates',CASE WHEN jsonb_typeof(s.notification_preferences->'issue_status_updates')='boolean' THEN (s.notification_preferences->>'issue_status_updates')::boolean ELSE true END,
    'notify_assignment_updates',CASE WHEN jsonb_typeof(s.notification_preferences->'assignment_updates')='boolean' THEN (s.notification_preferences->>'assignment_updates')::boolean ELSE true END)
    INTO v_new FROM public.organisations o JOIN public.organisation_settings s ON s.organisation_id=o.id WHERE o.id=p_organisation_id;
  IF v_old IS DISTINCT FROM v_new THEN INSERT INTO public.organisation_settings_audit(organisation_id,actor_id,old_settings,new_settings) VALUES(p_organisation_id,auth.uid(),v_old,v_new); END IF;
END $$;
REVOKE ALL ON FUNCTION public.get_organisation_admin_settings_v3(uuid),public.update_organisation_admin_settings_v3(uuid,text,text,boolean,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_organisation_admin_settings_v3(uuid),public.update_organisation_admin_settings_v3(uuid,text,text,boolean,text,jsonb) TO authenticated;

-- Private lifecycle-only helper: existing and future security/SYSTEM messages
-- do not pass through this optional-issue-notification path.
CREATE FUNCTION public.emit_optional_issue_notification(p_user_id uuid,p_issue_id uuid,p_title text,p_message text,p_type public.notification_type,p_event text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_preferences jsonb; v_enabled boolean:=true; v_key text;
BEGIN
  IF p_event='STATUS' AND p_type IN ('STATUS_UPDATE','ISSUE_RESOLVED','REOPENED') THEN v_key:='issue_status_updates';
  ELSIF p_event='ASSIGNMENT' AND p_type='NEW_ASSIGNMENT' THEN v_key:='assignment_updates';
  ELSE RAISE EXCEPTION 'Invalid optional notification event' USING ERRCODE='check_violation'; END IF;
  SELECT s.notification_preferences INTO v_preferences FROM public.issues i
    LEFT JOIN public.organisation_settings s ON s.organisation_id=i.organisation_id
    WHERE i.id=p_issue_id AND i.reporter_id=p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid notification recipient' USING ERRCODE='foreign_key_violation'; END IF;
  IF jsonb_typeof(v_preferences->v_key)='boolean' THEN v_enabled:=(v_preferences->>v_key)::boolean; END IF;
  IF v_enabled THEN INSERT INTO public.notifications(user_id,issue_id,title,message,type) VALUES(p_user_id,p_issue_id,p_title,p_message,p_type); END IF;
END $$;
REVOKE ALL ON FUNCTION public.emit_optional_issue_notification(uuid,uuid,text,text,public.notification_type,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.log_issue_lifecycle_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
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
      PERFORM public.emit_optional_issue_notification(NEW.reporter_id, NEW.id, notif_title, notif_msg, notif_type,
        CASE WHEN notif_type='NEW_ASSIGNMENT' THEN 'ASSIGNMENT' ELSE 'STATUS' END);
    END IF;
  END IF;

  IF dept_or_lead_changed THEN
    INSERT INTO public.issue_updates (issue_id, author_id, previous_status, new_status, update_type, comment, is_internal, actor_context)
    VALUES (NEW.id, v_actor, NEW.status, NEW.status, 'ASSIGNMENT',
      'Assigned to department: ' || COALESCE(NEW.assigned_department, 'General Facilities') ||
      CASE WHEN NEW.assigned_to_name IS NOT NULL THEN ' (Lead: ' || NEW.assigned_to_name || ')' ELSE '' END,
      FALSE, v_context);
    PERFORM public.emit_optional_issue_notification(NEW.reporter_id, NEW.id, 'Maintenance Assigned',
      'Ticket ' || NEW.ticket_number || ' has been assigned to ' || COALESCE(NEW.assigned_department, 'facilities team') || '.',
      'NEW_ASSIGNMENT', 'ASSIGNMENT');
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
