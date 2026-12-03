-- Organisation membership management; never changes the global Auth account.
BEGIN;
CREATE TABLE public.organisation_membership_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL,
  target_id uuid NOT NULL,
  previous_role text NOT NULL,
  new_role text NOT NULL,
  previous_status text NOT NULL,
  new_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (organisation_id,actor_id) REFERENCES public.organisation_memberships(organisation_id,user_id),
  FOREIGN KEY (organisation_id,target_id) REFERENCES public.organisation_memberships(organisation_id,user_id)
);
CREATE INDEX organisation_membership_audit_org_time_idx ON public.organisation_membership_audit(organisation_id,created_at DESC);
ALTER TABLE public.organisation_membership_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organisation_membership_audit FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.organisation_membership_audit TO authenticated;
CREATE POLICY membership_audit_admin_read ON public.organisation_membership_audit FOR SELECT TO authenticated
USING (public.is_organisation_admin(organisation_id));

CREATE FUNCTION public.list_organisation_members(p_organisation_id uuid)
RETURNS TABLE(id uuid,email text,full_name text,role text,is_active boolean,department text,student_id_number text,created_at timestamptz,updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT p.id,p.email,p.full_name,
    CASE WHEN m.role='ORG_ADMIN' THEN 'ADMIN' ELSE 'STUDENT' END,
    (m.status='ACTIVE' AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())),
    m.department,m.student_id_number,coalesce(m.joined_at,p.created_at),m.updated_at
  FROM public.organisation_memberships m JOIN public.profiles p ON p.id=m.user_id JOIN auth.users u ON u.id=p.id
  WHERE m.organisation_id=p_organisation_id ORDER BY coalesce(m.joined_at,p.created_at) DESC;
END $$;

CREATE FUNCTION public.update_organisation_membership(p_organisation_id uuid,p_user_id uuid,p_role text DEFAULT NULL,p_status text DEFAULT NULL)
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
  IF v_old.status='PENDING' AND p_status='ACTIVE' THEN RAISE EXCEPTION 'Pending membership requires its onboarding flow' USING ERRCODE='insufficient_privilege'; END IF;
  v_role:=coalesce(p_role,v_old.role); v_status:=coalesce(p_status,v_old.status);
  IF v_status='ACTIVE' AND NOT EXISTS (SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=p_user_id AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())) THEN
    RAISE EXCEPTION 'Account is not eligible for an active membership' USING ERRCODE='insufficient_privilege';
  END IF;
  IF v_old.role='ORG_ADMIN' AND v_old.status='ACTIVE' AND (v_role<>'ORG_ADMIN' OR v_status<>'ACTIVE') AND NOT EXISTS (
    SELECT 1 FROM public.organisation_memberships m JOIN public.profiles p ON p.id=m.user_id JOIN auth.users u ON u.id=p.id
    WHERE m.organisation_id=p_organisation_id AND m.user_id<>p_user_id AND m.role='ORG_ADMIN' AND m.status='ACTIVE'
      AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
  ) THEN RAISE EXCEPTION 'Organisation must retain an eligible administrator' USING ERRCODE='check_violation'; END IF;
  UPDATE public.organisation_memberships SET role=v_role,status=v_status,updated_at=clock_timestamp()
  WHERE organisation_id=p_organisation_id AND user_id=p_user_id;
  INSERT INTO public.organisation_membership_audit(organisation_id,actor_id,target_id,previous_role,new_role,previous_status,new_status)
  VALUES(p_organisation_id,auth.uid(),p_user_id,v_old.role,v_role,v_old.status,v_status);
  RETURN p_user_id;
END $$;
REVOKE ALL ON FUNCTION public.list_organisation_members(uuid),public.update_organisation_membership(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.list_organisation_members(uuid),public.update_organisation_membership(uuid,uuid,text,text) TO authenticated;
CREATE FUNCTION public.organisation_ai_enabled(p_organisation_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT public.has_active_organisation_membership(p_organisation_id) AND EXISTS (
    SELECT 1 FROM public.organisation_settings s WHERE s.organisation_id=p_organisation_id AND s.ai_enabled IS TRUE
  );
$$;
REVOKE ALL ON FUNCTION public.organisation_ai_enabled(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.organisation_ai_enabled(uuid) TO authenticated;
COMMIT;
