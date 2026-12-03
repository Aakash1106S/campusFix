-- Privileged AI operations must recheck revocation and consent in the same
-- transaction as the read or write. Only the server service role calls these.
BEGIN;

CREATE FUNCTION public.lock_tenant_ai_actor(p_organisation_id uuid,p_actor_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Trusted service required' USING ERRCODE='insufficient_privilege';
  END IF;
  PERFORM 1 FROM public.organisations o
    JOIN public.organisation_settings s ON s.organisation_id=o.id
    JOIN public.organisation_memberships m ON m.organisation_id=o.id AND m.user_id=p_actor_id
    JOIN public.profiles p ON p.id=m.user_id
    JOIN auth.users u ON u.id=p.id
    WHERE o.id=p_organisation_id AND o.status='ACTIVE' AND s.ai_enabled IS TRUE
      AND m.status='ACTIVE' AND p.is_active IS TRUE AND u.email_confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
    FOR SHARE OF o,s,m,p,u;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.authorize_tenant_ai_request(p_organisation_id uuid,p_issue_id uuid,p_actor_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.lock_tenant_ai_actor(p_organisation_id,p_actor_id) THEN RETURN false; END IF;
  PERFORM 1 FROM public.issues i WHERE i.id=p_issue_id AND i.organisation_id=p_organisation_id AND i.reporter_id=p_actor_id AND i.ai_status='PENDING' FOR SHARE;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.read_tenant_ai_candidates(p_organisation_id uuid,p_issue_id uuid,p_actor_id uuid)
RETURNS TABLE(id uuid,ticket_number text,title text,description text,building text,floor text,room_or_area text,category text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_issue public.issues;
BEGIN
  IF NOT public.lock_tenant_ai_actor(p_organisation_id,p_actor_id) THEN RETURN; END IF;
  SELECT * INTO v_issue FROM public.issues i WHERE i.id=p_issue_id AND i.organisation_id=p_organisation_id AND i.reporter_id=p_actor_id AND i.ai_status<>'OVERRIDDEN' FOR SHARE;
  IF NOT FOUND THEN RETURN; END IF;
  RETURN QUERY SELECT i.id,i.ticket_number,i.title,i.description,i.building,i.floor,i.room_or_area,i.category
    FROM public.issues i WHERE i.organisation_id=p_organisation_id AND i.building=v_issue.building
      AND i.id<>p_issue_id AND i.status NOT IN ('RESOLVED','REJECTED')
      AND i.created_at>=clock_timestamp()-interval '14 days' ORDER BY i.created_at DESC LIMIT 12;
END $$;

CREATE FUNCTION public.write_tenant_ai_result(p_organisation_id uuid,p_issue_id uuid,p_actor_id uuid,p_status text,p_suggestion jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.lock_tenant_ai_actor(p_organisation_id,p_actor_id) THEN RETURN false; END IF;
  IF p_status IS NULL OR p_status NOT IN ('COMPLETED','UNAVAILABLE') OR
     (p_status='COMPLETED' AND (jsonb_typeof(p_suggestion) IS DISTINCT FROM 'object'
       OR NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.organisation_id=p_organisation_id AND c.code=p_suggestion->>'suggested_category' AND c.is_active)
       OR coalesce(p_suggestion->>'suggested_priority','') NOT IN ('LOW','MEDIUM','HIGH','URGENT')
       OR length(coalesce(p_suggestion->>'executive_summary','')) NOT BETWEEN 5 AND 240
       OR length(coalesce(p_suggestion->>'suggested_department','')) NOT BETWEEN 2 AND 120)) THEN
    RAISE EXCEPTION 'Invalid AI result' USING ERRCODE='check_violation';
  END IF;
  UPDATE public.issues SET ai_status=p_status,
    ai_suggested_category=CASE WHEN p_status='COMPLETED' THEN p_suggestion->>'suggested_category' ELSE NULL END,
    ai_suggested_priority=CASE WHEN p_status='COMPLETED' THEN (p_suggestion->>'suggested_priority')::public.issue_priority ELSE NULL END,
    ai_summary=CASE WHEN p_status='COMPLETED' THEN p_suggestion->>'executive_summary' ELSE NULL END,
    ai_suggested_department=CASE WHEN p_status='COMPLETED' THEN p_suggestion->>'suggested_department' ELSE NULL END
  WHERE id=p_issue_id AND organisation_id=p_organisation_id AND reporter_id=p_actor_id AND ai_status='PENDING';
  RETURN FOUND;
END $$;

CREATE FUNCTION public.write_tenant_ai_duplicate(p_organisation_id uuid,p_issue_id uuid,p_actor_id uuid,p_primary_issue_id uuid,p_title text,p_confidence numeric)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_issue public.issues; v_group uuid;
BEGIN
  IF NOT public.lock_tenant_ai_actor(p_organisation_id,p_actor_id) THEN RETURN false; END IF;
  IF p_primary_issue_id=p_issue_id OR p_primary_issue_id IS NULL OR length(trim(coalesce(p_title,''))) NOT BETWEEN 1 AND 150 OR p_confidence IS NULL OR p_confidence NOT BETWEEN 75 AND 100 THEN RETURN false; END IF;
  SELECT * INTO v_issue FROM public.issues i WHERE i.id=p_issue_id AND i.organisation_id=p_organisation_id AND i.reporter_id=p_actor_id AND i.ai_status<>'OVERRIDDEN' FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM public.issues i WHERE i.id=p_primary_issue_id AND i.organisation_id=p_organisation_id
    AND i.building=v_issue.building AND i.status NOT IN ('RESOLVED','REJECTED') AND i.created_at>=clock_timestamp()-interval '14 days' FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.issue_groups(organisation_id,primary_issue_id,group_title,ai_confidence_score,status)
    VALUES(p_organisation_id,p_primary_issue_id,trim(p_title),p_confidence,'PROPOSED') RETURNING id INTO v_group;
  INSERT INTO public.issue_group_members(organisation_id,group_id,issue_id)
    VALUES(p_organisation_id,v_group,p_primary_issue_id),(p_organisation_id,v_group,p_issue_id);
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.lock_tenant_ai_actor(uuid,uuid),public.authorize_tenant_ai_request(uuid,uuid,uuid),public.read_tenant_ai_candidates(uuid,uuid,uuid),public.write_tenant_ai_result(uuid,uuid,uuid,text,jsonb),public.write_tenant_ai_duplicate(uuid,uuid,uuid,uuid,text,numeric) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.authorize_tenant_ai_request(uuid,uuid,uuid),public.read_tenant_ai_candidates(uuid,uuid,uuid),public.write_tenant_ai_result(uuid,uuid,uuid,text,jsonb),public.write_tenant_ai_duplicate(uuid,uuid,uuid,uuid,text,numeric) TO service_role;
COMMIT;
