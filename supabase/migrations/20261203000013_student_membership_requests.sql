-- Opt-in administrator-approved student membership requests.
BEGIN;
CREATE TABLE public.student_membership_request_limits (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count>0),
  PRIMARY KEY(user_id,window_started_at)
);
ALTER TABLE public.student_membership_request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_membership_request_limits FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.request_student_membership(p_slug text,p_student_id text,p_department text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_organisation uuid; v_count integer; v_window timestamptz:=date_trunc('minute',clock_timestamp());
BEGIN
  IF NOT public.is_current_user_active_verified() THEN RAISE EXCEPTION 'Verified account required' USING ERRCODE='insufficient_privilege'; END IF;
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR length(p_slug)>80
     OR length(coalesce(p_student_id,''))>80 OR length(coalesce(p_department,''))>120 THEN
    RAISE EXCEPTION 'Invalid membership request' USING ERRCODE='check_violation';
  END IF;
  INSERT INTO public.student_membership_request_limits(user_id,window_started_at,request_count)
  VALUES(auth.uid(),v_window,1) ON CONFLICT(user_id,window_started_at) DO UPDATE
    SET request_count=public.student_membership_request_limits.request_count+1
    WHERE public.student_membership_request_limits.request_count<5
  RETURNING request_count INTO v_count;
  IF NOT FOUND THEN RETURN 'RATE_LIMITED'; END IF;
  SELECT o.id INTO v_organisation FROM public.organisations o JOIN public.organisation_settings s ON s.organisation_id=o.id
    WHERE o.slug=p_slug AND o.status='ACTIVE' AND s.student_registration_policy='APPROVAL_REQUIRED';
  -- Identical responses avoid disclosing whether an organisation or membership exists.
  IF v_organisation IS NOT NULL THEN
    INSERT INTO public.organisation_memberships(organisation_id,user_id,role,status,student_id_number,department)
    VALUES(v_organisation,auth.uid(),'STUDENT','PENDING',nullif(trim(p_student_id),''),nullif(trim(p_department),''))
    ON CONFLICT(organisation_id,user_id) DO NOTHING;
  END IF;
  RETURN 'RECEIVED';
END $$;

CREATE FUNCTION public.list_organisation_members_v2(p_organisation_id uuid)
RETURNS TABLE(id uuid,email text,full_name text,role text,is_active boolean,department text,student_id_number text,created_at timestamptz,updated_at timestamptz,membership_status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT x.id,x.email,x.full_name,x.role,x.is_active,x.department,x.student_id_number,x.created_at,x.updated_at,m.status
    FROM public.list_organisation_members(p_organisation_id) x JOIN public.organisation_memberships m ON m.organisation_id=p_organisation_id AND m.user_id=x.id;
END $$;

CREATE FUNCTION public.get_organisation_admin_settings_v2(p_organisation_id uuid)
RETURNS TABLE(name text,ticket_prefix text,ai_enabled boolean,student_registration_policy text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT x.name,x.ticket_prefix,x.ai_enabled,s.student_registration_policy
    FROM public.get_organisation_admin_settings(p_organisation_id) x JOIN public.organisation_settings s ON s.organisation_id=p_organisation_id;
END $$;

CREATE FUNCTION public.update_organisation_admin_settings_v2(p_organisation_id uuid,p_name text,p_ticket_prefix text,p_ai_enabled boolean,p_student_registration_policy text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_old text;
BEGIN
  IF p_student_registration_policy NOT IN ('DISABLED','INVITATION_ONLY','APPROVAL_REQUIRED') THEN
    RAISE EXCEPTION 'Unsupported registration policy' USING ERRCODE='check_violation';
  END IF;
  PERFORM public.update_organisation_admin_settings(p_organisation_id,p_name,p_ticket_prefix,p_ai_enabled);
  SELECT student_registration_policy INTO v_old FROM public.organisation_settings WHERE organisation_id=p_organisation_id FOR UPDATE;
  IF v_old IS DISTINCT FROM p_student_registration_policy THEN
    UPDATE public.organisation_settings SET student_registration_policy=p_student_registration_policy,updated_at=clock_timestamp() WHERE organisation_id=p_organisation_id;
    INSERT INTO public.organisation_settings_audit(organisation_id,actor_id,old_settings,new_settings)
      VALUES(p_organisation_id,auth.uid(),jsonb_build_object('student_registration_policy',v_old),jsonb_build_object('student_registration_policy',p_student_registration_policy));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.update_organisation_membership(p_organisation_id uuid,p_user_id uuid,p_role text DEFAULT NULL,p_status text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_old public.organisation_memberships; v_role text; v_status text;
BEGIN
  -- One lock per organisation serializes concurrent administrator demotions.
  PERFORM 1 FROM public.organisations WHERE id=p_organisation_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND OR NOT public.is_organisation_admin(p_organisation_id) THEN
    RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege';
  END IF;
  SELECT * INTO v_old FROM public.organisation_memberships WHERE organisation_id=p_organisation_id AND user_id=p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Membership unavailable' USING ERRCODE='no_data_found'; END IF;
  IF p_user_id=auth.uid() THEN RAISE EXCEPTION 'Cannot modify your own membership' USING ERRCODE='insufficient_privilege'; END IF;
  IF p_role IS NOT NULL AND p_role <> 'STUDENT' THEN RAISE EXCEPTION 'Administrator access requires an invitation' USING ERRCODE='insufficient_privilege'; END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('ACTIVE','SUSPENDED') THEN RAISE EXCEPTION 'Invalid membership status' USING ERRCODE='check_violation'; END IF;
  IF v_old.status='PENDING' AND p_status='ACTIVE' AND v_old.role<>'STUDENT' THEN RAISE EXCEPTION 'Pending membership requires its onboarding flow' USING ERRCODE='insufficient_privilege'; END IF;
  v_role:=coalesce(p_role,v_old.role); v_status:=coalesce(p_status,v_old.status);
  IF v_status='ACTIVE' AND NOT EXISTS (SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=p_user_id AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())) THEN
    RAISE EXCEPTION 'Account is not eligible for an active membership' USING ERRCODE='insufficient_privilege';
  END IF;
  IF v_old.role='ORG_ADMIN' AND v_old.status='ACTIVE' AND (v_role<>'ORG_ADMIN' OR v_status<>'ACTIVE') AND NOT EXISTS (
    SELECT 1 FROM public.organisation_memberships m JOIN public.profiles p ON p.id=m.user_id JOIN auth.users u ON u.id=p.id
    WHERE m.organisation_id=p_organisation_id AND m.user_id<>p_user_id AND m.role='ORG_ADMIN' AND m.status='ACTIVE'
      AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
  ) THEN RAISE EXCEPTION 'Organisation must retain an eligible administrator' USING ERRCODE='check_violation'; END IF;
  UPDATE public.organisation_memberships SET role=v_role,status=v_status,joined_at=CASE WHEN v_status='ACTIVE' THEN coalesce(joined_at,clock_timestamp()) ELSE joined_at END,updated_at=clock_timestamp()
  WHERE organisation_id=p_organisation_id AND user_id=p_user_id;
  INSERT INTO public.organisation_membership_audit(organisation_id,actor_id,target_id,previous_role,new_role,previous_status,new_status)
  VALUES(p_organisation_id,auth.uid(),p_user_id,v_old.role,v_role,v_old.status,v_status);
  RETURN p_user_id;
END $$;
REVOKE ALL ON FUNCTION public.request_student_membership(text,text,text),public.list_organisation_members_v2(uuid),public.get_organisation_admin_settings_v2(uuid),public.update_organisation_admin_settings_v2(uuid,text,text,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.request_student_membership(text,text,text),public.list_organisation_members_v2(uuid),public.get_organisation_admin_settings_v2(uuid),public.update_organisation_admin_settings_v2(uuid,text,text,boolean,text) TO authenticated;
COMMIT;
