-- Default to a truthful AI-unavailable state without granting student metadata updates.
BEGIN;

ALTER TABLE public.issues ALTER COLUMN ai_status SET DEFAULT 'UNAVAILABLE';

CREATE OR REPLACE FUNCTION public.enforce_tenant_issue_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    IF NEW.reporter_id IS DISTINCT FROM auth.uid() OR NOT public.has_active_organisation_membership(NEW.organisation_id)
       OR NEW.status IS DISTINCT FROM 'REPORTED' OR NEW.assigned_department IS NOT NULL
       OR NEW.assigned_to_name IS NOT NULL OR NEW.resolution_notes IS NOT NULL
       OR coalesce(array_length(NEW.resolution_photo_urls,1),0)>0 OR NEW.resolved_at IS NOT NULL
       OR NEW.reopened_at IS NOT NULL OR NEW.reopened_reason IS NOT NULL
       OR NEW.ai_suggested_category IS NOT NULL OR NEW.ai_suggested_priority IS NOT NULL
       OR NEW.ai_summary IS NOT NULL OR NEW.ai_suggested_department IS NOT NULL
       OR NEW.ai_status IS DISTINCT FROM 'UNAVAILABLE' OR coalesce(array_length(NEW.photo_urls,1),0)>0 THEN
      RAISE EXCEPTION 'Invalid tenant issue submission' USING ERRCODE='insufficient_privilege';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.organisation_id=NEW.organisation_id AND c.code=NEW.category AND c.is_active) THEN
      RAISE EXCEPTION 'Invalid tenant category' USING ERRCODE='foreign_key_violation';
    END IF;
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
       OR NEW.ai_status IS DISTINCT FROM 'UNAVAILABLE' OR coalesce(array_length(NEW.photo_urls,1),0)>0 THEN
      RAISE EXCEPTION 'Invalid tenant issue submission' USING ERRCODE='insufficient_privilege';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.organisation_id=NEW.organisation_id AND c.code=NEW.category AND c.is_active) THEN
      RAISE EXCEPTION 'Invalid tenant category' USING ERRCODE='foreign_key_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.authorize_tenant_ai_request(p_organisation_id uuid,p_issue_id uuid,p_actor_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.lock_tenant_ai_actor(p_organisation_id,p_actor_id) THEN RETURN false; END IF;
  PERFORM 1 FROM public.issues i WHERE i.id=p_issue_id AND i.organisation_id=p_organisation_id AND i.reporter_id=p_actor_id
    AND i.ai_status IN ('UNAVAILABLE','PENDING') AND i.ai_suggested_category IS NULL AND i.ai_suggested_priority IS NULL
    AND i.ai_summary IS NULL AND i.ai_suggested_department IS NULL FOR SHARE;
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.read_tenant_ai_candidates(p_organisation_id uuid,p_issue_id uuid,p_actor_id uuid)
RETURNS TABLE(id uuid,ticket_number text,title text,description text,building text,floor text,room_or_area text,category text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_issue public.issues;
BEGIN
  IF NOT public.lock_tenant_ai_actor(p_organisation_id,p_actor_id) THEN RETURN; END IF;
  SELECT * INTO v_issue FROM public.issues i WHERE i.id=p_issue_id AND i.organisation_id=p_organisation_id AND i.reporter_id=p_actor_id AND i.ai_status='COMPLETED' FOR SHARE;
  IF NOT FOUND THEN RETURN; END IF;
  RETURN QUERY SELECT i.id,i.ticket_number,i.title,i.description,i.building,i.floor,i.room_or_area,i.category
    FROM public.issues i WHERE i.organisation_id=p_organisation_id AND i.building=v_issue.building
      AND i.id<>p_issue_id AND i.status NOT IN ('RESOLVED','REJECTED')
      AND i.created_at>=clock_timestamp()-interval '14 days' ORDER BY i.created_at DESC LIMIT 12;
END $$;

CREATE OR REPLACE FUNCTION public.write_tenant_ai_result(p_organisation_id uuid,p_issue_id uuid,p_actor_id uuid,p_status text,p_suggestion jsonb)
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
  WHERE id=p_issue_id AND organisation_id=p_organisation_id AND reporter_id=p_actor_id AND ai_status IN ('UNAVAILABLE','PENDING')
    AND ai_suggested_category IS NULL AND ai_suggested_priority IS NULL AND ai_summary IS NULL AND ai_suggested_department IS NULL;
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.write_tenant_ai_duplicate(p_organisation_id uuid,p_issue_id uuid,p_actor_id uuid,p_primary_issue_id uuid,p_title text,p_confidence numeric)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_issue public.issues; v_group uuid;
BEGIN
  IF NOT public.lock_tenant_ai_actor(p_organisation_id,p_actor_id) THEN RETURN false; END IF;
  IF p_primary_issue_id=p_issue_id OR p_primary_issue_id IS NULL OR length(trim(coalesce(p_title,''))) NOT BETWEEN 1 AND 150 OR p_confidence IS NULL OR p_confidence NOT BETWEEN 75 AND 100 THEN RETURN false; END IF;
  -- Lock both issues in a stable order to serialize retries and avoid a
  -- deadlock when two reports nominate each other concurrently.
  PERFORM 1 FROM public.issues i WHERE i.organisation_id=p_organisation_id AND i.id IN (p_issue_id,p_primary_issue_id) ORDER BY i.id FOR UPDATE;
  SELECT * INTO v_issue FROM public.issues i WHERE i.id=p_issue_id AND i.organisation_id=p_organisation_id AND i.reporter_id=p_actor_id AND i.ai_status='COMPLETED';
  IF NOT FOUND THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.issue_group_members gm WHERE gm.organisation_id=p_organisation_id AND gm.issue_id=p_issue_id) THEN RETURN false; END IF;
  PERFORM 1 FROM public.issues i WHERE i.id=p_primary_issue_id AND i.organisation_id=p_organisation_id
    AND i.building=v_issue.building AND i.status NOT IN ('RESOLVED','REJECTED') AND i.created_at>=clock_timestamp()-interval '14 days';
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.issue_groups(organisation_id,primary_issue_id,group_title,ai_confidence_score,status)
    VALUES(p_organisation_id,p_primary_issue_id,trim(p_title),p_confidence,'PROPOSED') RETURNING id INTO v_group;
  INSERT INTO public.issue_group_members(organisation_id,group_id,issue_id)
    VALUES(p_organisation_id,v_group,p_primary_issue_id),(p_organisation_id,v_group,p_issue_id);
  RETURN true;
END $$;

COMMIT;
