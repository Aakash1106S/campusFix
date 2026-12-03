-- Control plane and invitation foundations. Application and delivery cutover required.
BEGIN;
ALTER TABLE public.organisation_admin_invitations ALTER COLUMN inviter_membership_id DROP NOT NULL;
ALTER TABLE public.organisation_admin_invitations ADD COLUMN owner_inviter_id uuid REFERENCES public.platform_owners(user_id) ON DELETE RESTRICT;
ALTER TABLE public.organisation_admin_invitations ADD COLUMN accepted_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT;
ALTER TABLE public.organisation_admin_invitations ADD CONSTRAINT organisation_admin_invitations_one_inviter
  CHECK (num_nonnulls(inviter_membership_id,owner_inviter_id)=1);
ALTER TABLE public.organisation_admin_invitations ADD CONSTRAINT organisation_admin_invitations_org_id_key UNIQUE(organisation_id,id);
CREATE TABLE public.organisation_invitation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  invitation_id uuid NOT NULL,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  event text NOT NULL CHECK(event IN ('CREATED','ACCEPTED','REVOKED','RESENT')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(organisation_id,invitation_id) REFERENCES public.organisation_admin_invitations(organisation_id,id) ON DELETE RESTRICT
);
ALTER TABLE public.organisation_invitation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organisation_invitation_events FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.organisation_invitation_events TO authenticated;
CREATE POLICY organisation_invitation_events_read ON public.organisation_invitation_events FOR SELECT TO authenticated
USING (public.is_organisation_admin(organisation_id) OR public.is_platform_owner());

CREATE OR REPLACE FUNCTION public.tenant_inviter_must_be_active_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NEW.owner_inviter_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.platform_owners po JOIN public.profiles p ON p.id=po.user_id JOIN auth.users u ON u.id=p.id
      JOIN public.organisations o ON o.id=NEW.organisation_id
      WHERE po.user_id=NEW.owner_inviter_id AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
        AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) AND o.status='ACTIVE') THEN
      RAISE EXCEPTION 'Active platform owner required' USING ERRCODE='insufficient_privilege';
    END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.organisation_memberships m JOIN public.profiles p ON p.id=m.user_id
      JOIN auth.users u ON u.id=p.id JOIN public.organisations o ON o.id=m.organisation_id
      WHERE m.id=NEW.inviter_membership_id AND m.organisation_id=NEW.organisation_id AND m.role='ORG_ADMIN' AND m.status='ACTIVE'
        AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
        AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) AND o.status='ACTIVE') THEN
      RAISE EXCEPTION 'Active organisation administrator required' USING ERRCODE='insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER tenant_inviter_check ON public.organisation_admin_invitations;
CREATE TRIGGER tenant_inviter_check BEFORE INSERT OR UPDATE OF organisation_id,inviter_membership_id,owner_inviter_id
  ON public.organisation_admin_invitations FOR EACH ROW EXECUTE FUNCTION public.tenant_inviter_must_be_active_admin();

CREATE TABLE public.organisation_application_limits (
  subject text NOT NULL,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK(request_count>0),
  PRIMARY KEY(subject,window_started_at)
);
ALTER TABLE public.organisation_application_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organisation_application_limits FROM PUBLIC,anon,authenticated;
CREATE TABLE public.organisation_invitation_accept_limits (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK(request_count>0),
  PRIMARY KEY(user_id,window_started_at)
);
ALTER TABLE public.organisation_invitation_accept_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organisation_invitation_accept_limits FROM PUBLIC,anon,authenticated;
CREATE TABLE public.organisation_invitation_delivery_limits (
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK(request_count>0),
  PRIMARY KEY(organisation_id,window_started_at)
);
ALTER TABLE public.organisation_invitation_delivery_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organisation_invitation_delivery_limits FROM PUBLIC,anon,authenticated;
CREATE UNIQUE INDEX organisation_applications_pending_slug_idx ON public.organisation_applications ((organisation_details->>'slug')) WHERE status='PENDING';
CREATE UNIQUE INDEX organisation_applications_pending_email_idx ON public.organisation_applications (lower(applicant_email)) WHERE status='PENDING';

CREATE FUNCTION public.submit_organisation_application(p_name text,p_slug text,p_type text,p_applicant_email text,p_admin_email text,p_details jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,extensions AS $$
DECLARE v_count integer; v_minute timestamptz:=date_trunc('minute',clock_timestamp()); v_hour timestamptz:=date_trunc('hour',clock_timestamp());
  v_email text:=lower(trim(p_applicant_email)); v_admin_email text:=lower(trim(p_admin_email));
BEGIN
  IF p_name IS NULL OR length(trim(p_name)) NOT BETWEEN 2 AND 200 OR p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR length(p_slug)>80
    OR p_type IS NULL OR length(trim(p_type)) NOT BETWEEN 2 AND 80 OR v_email IS NULL OR v_admin_email IS NULL
    OR v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR v_admin_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR length(v_email)>254 OR length(v_admin_email)>254 OR jsonb_typeof(p_details) IS DISTINCT FROM 'object' OR length(p_details::text)>6000 THEN
    RAISE EXCEPTION 'Invalid organisation application' USING ERRCODE='check_violation';
  END IF;
  INSERT INTO public.organisation_application_limits(subject,window_started_at,request_count) VALUES('global',v_minute,1)
    ON CONFLICT(subject,window_started_at) DO UPDATE SET request_count=public.organisation_application_limits.request_count+1
    WHERE public.organisation_application_limits.request_count<30 RETURNING request_count INTO v_count;
  IF NOT FOUND THEN RETURN 'RATE_LIMITED'; END IF;
  INSERT INTO public.organisation_application_limits(subject,window_started_at,request_count)
    VALUES(encode(extensions.digest(v_email,'sha256'),'hex'),v_hour,1)
    ON CONFLICT(subject,window_started_at) DO UPDATE SET request_count=public.organisation_application_limits.request_count+1
    WHERE public.organisation_application_limits.request_count<3 RETURNING request_count INTO v_count;
  IF NOT FOUND THEN RETURN 'RATE_LIMITED'; END IF;
  IF EXISTS (SELECT 1 FROM public.organisations WHERE slug=p_slug) THEN RETURN 'RECEIVED'; END IF;
  INSERT INTO public.organisation_applications(organisation_details,applicant_id,applicant_email,proposed_admin_email)
    VALUES(p_details || jsonb_build_object('name',trim(p_name),'slug',p_slug,'organisation_type',trim(p_type)),auth.uid(),v_email,v_admin_email)
    ON CONFLICT DO NOTHING;
  RETURN 'RECEIVED';
END $$;

CREATE FUNCTION public.owner_list_organisation_applications()
RETURNS TABLE(id uuid,organisation_details jsonb,applicant_email text,proposed_admin_email text,status text,created_at timestamptz,organisation_id uuid,first_invitation_id uuid,first_invitation_status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_platform_owner() THEN RAISE EXCEPTION 'Platform owner required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT a.id,a.organisation_details,a.applicant_email,a.proposed_admin_email,a.status,a.created_at,a.organisation_id,i.id,i.status
    FROM public.organisation_applications a LEFT JOIN LATERAL (
      SELECT inv.id,inv.status FROM public.organisation_admin_invitations inv
      WHERE inv.organisation_id=a.organisation_id AND inv.owner_inviter_id IS NOT NULL ORDER BY inv.created_at LIMIT 1
    ) i ON true ORDER BY a.created_at DESC LIMIT 200;
END $$;

CREATE FUNCTION public.owner_decide_organisation_application(p_application_id uuid,p_approve boolean,p_token_hash text DEFAULT NULL,p_reason text DEFAULT NULL,p_verified boolean DEFAULT false)
RETURNS TABLE(organisation_id uuid,invitation_id uuid,invite_email text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE a public.organisation_applications; v_org uuid; v_invitation uuid; v_slug text;
BEGIN
  IF NOT public.is_platform_owner() THEN RAISE EXCEPTION 'Platform owner required' USING ERRCODE='insufficient_privilege'; END IF;
  SELECT * INTO a FROM public.organisation_applications WHERE id=p_application_id FOR UPDATE;
  IF NOT FOUND OR a.status<>'PENDING' THEN RAISE EXCEPTION 'Pending application unavailable' USING ERRCODE='check_violation'; END IF;
  IF p_approve IS FALSE THEN
    IF length(trim(coalesce(p_reason,'')))<5 OR length(p_reason)>1000 THEN RAISE EXCEPTION 'A rejection reason is required' USING ERRCODE='check_violation'; END IF;
    UPDATE public.organisation_applications SET status='REJECTED',rejection_reason=trim(p_reason),reviewed_at=clock_timestamp(),reviewed_by=auth.uid() WHERE id=a.id;
    RETURN QUERY SELECT NULL::uuid,NULL::uuid,NULL::text; RETURN;
  END IF;
  IF p_approve IS DISTINCT FROM true OR p_verified IS DISTINCT FROM true OR p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Verification and a valid approval are required' USING ERRCODE='check_violation'; END IF;
  v_slug:=a.organisation_details->>'slug';
  INSERT INTO public.organisations(name,slug,organisation_type,official_email,status,approved_at,approved_by)
    VALUES(a.organisation_details->>'name',v_slug,a.organisation_details->>'organisation_type',a.applicant_email,'ACTIVE',clock_timestamp(),auth.uid()) RETURNING id INTO v_org;
  INSERT INTO public.organisation_settings(organisation_id) VALUES(v_org);
  INSERT INTO public.organisation_admin_invitations(organisation_id,owner_inviter_id,email,token_hash,expires_at)
    VALUES(v_org,auth.uid(),a.proposed_admin_email,p_token_hash,clock_timestamp()+interval '24 hours') RETURNING id INTO v_invitation;
  INSERT INTO public.organisation_invitation_events(organisation_id,invitation_id,actor_id,event) VALUES(v_org,v_invitation,auth.uid(),'CREATED');
  UPDATE public.organisation_applications SET status='APPROVED',verification_status='VERIFIED',organisation_id=v_org,reviewed_at=clock_timestamp(),reviewed_by=auth.uid() WHERE id=a.id;
  RETURN QUERY SELECT v_org,v_invitation,a.proposed_admin_email;
END $$;

CREATE FUNCTION public.accept_organisation_admin_invitation(p_token text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,extensions AS $$
DECLARE inv public.organisation_admin_invitations; v_user auth.users; v_existing public.organisation_memberships; v_hash text; v_count integer;
BEGIN
  IF NOT public.is_current_user_active_verified() OR p_token !~ '^[0-9a-f]{64}$' THEN RETURN 'UNAVAILABLE'; END IF;
  INSERT INTO public.organisation_invitation_accept_limits(user_id,window_started_at,request_count) VALUES(auth.uid(),date_trunc('minute',clock_timestamp()),1)
    ON CONFLICT(user_id,window_started_at) DO UPDATE SET request_count=public.organisation_invitation_accept_limits.request_count+1
    WHERE public.organisation_invitation_accept_limits.request_count<10 RETURNING request_count INTO v_count;
  IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  v_hash:=encode(extensions.digest(p_token,'sha256'),'hex');
  SELECT * INTO inv FROM public.organisation_admin_invitations WHERE token_hash=v_hash;
  IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  PERFORM 1 FROM public.organisations WHERE id=inv.organisation_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  SELECT * INTO inv FROM public.organisation_admin_invitations WHERE id=inv.id AND token_hash=v_hash FOR UPDATE;
  IF NOT FOUND OR inv.status<>'PENDING' OR inv.expires_at<=clock_timestamp() THEN RETURN 'UNAVAILABLE'; END IF;
  SELECT * INTO v_user FROM auth.users WHERE id=auth.uid() FOR SHARE;
  IF NOT FOUND OR v_user.email_confirmed_at IS NULL OR v_user.deleted_at IS NOT NULL
     OR (v_user.banned_until IS NOT NULL AND v_user.banned_until>clock_timestamp()) OR lower(v_user.email) IS DISTINCT FROM inv.email THEN RETURN 'UNAVAILABLE'; END IF;
  PERFORM 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.is_active FOR SHARE;
  IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  -- Recheck inviter eligibility at acceptance time.
  IF inv.owner_inviter_id IS NOT NULL THEN
    PERFORM 1 FROM public.platform_owners po JOIN public.profiles p ON p.id=po.user_id JOIN auth.users u ON u.id=p.id
      WHERE po.user_id=inv.owner_inviter_id AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) FOR SHARE OF po,p,u;
    IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  ELSE
    PERFORM 1 FROM public.organisation_memberships m JOIN public.profiles p ON p.id=m.user_id JOIN auth.users u ON u.id=p.id
      WHERE m.id=inv.inviter_membership_id AND m.organisation_id=inv.organisation_id AND m.role='ORG_ADMIN' AND m.status='ACTIVE'
        AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) FOR SHARE OF m,p,u;
    IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  END IF;
  SELECT * INTO v_existing FROM public.organisation_memberships WHERE organisation_id=inv.organisation_id AND user_id=auth.uid() FOR UPDATE;
  IF FOUND AND v_existing.status='SUSPENDED' THEN RETURN 'UNAVAILABLE'; END IF;
  INSERT INTO public.organisation_memberships(organisation_id,user_id,role,status,joined_at)
    VALUES(inv.organisation_id,auth.uid(),'ORG_ADMIN','ACTIVE',clock_timestamp())
    ON CONFLICT(organisation_id,user_id) DO UPDATE SET role='ORG_ADMIN',status='ACTIVE',joined_at=coalesce(public.organisation_memberships.joined_at,clock_timestamp()),updated_at=clock_timestamp();
  UPDATE public.organisation_admin_invitations SET status='ACCEPTED',accepted_at=clock_timestamp(),accepted_by=auth.uid() WHERE id=inv.id;
  INSERT INTO public.organisation_invitation_events(organisation_id,invitation_id,actor_id,event) VALUES(inv.organisation_id,inv.id,auth.uid(),'ACCEPTED');
  RETURN 'ACCEPTED';
END $$;

CREATE FUNCTION public.create_tenant_admin_invitation(p_organisation_id uuid,p_email text,p_token_hash text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_inviter uuid; v_id uuid; v_email text:=lower(trim(p_email));
BEGIN
  PERFORM 1 FROM public.organisations WHERE id=p_organisation_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND OR NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  IF v_email IS NULL OR length(v_email)>254 OR v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid invitation' USING ERRCODE='check_violation';
  END IF;
  IF (SELECT count(*) FROM public.organisation_admin_invitations WHERE organisation_id=p_organisation_id AND created_at>clock_timestamp()-interval '1 hour')>=10 THEN
    RAISE EXCEPTION 'Invitation rate limit reached' USING ERRCODE='check_violation';
  END IF;
  UPDATE public.organisation_admin_invitations SET status='EXPIRED' WHERE organisation_id=p_organisation_id AND email=v_email AND status='PENDING' AND expires_at<=clock_timestamp();
  SELECT id INTO v_inviter FROM public.organisation_memberships WHERE organisation_id=p_organisation_id AND user_id=auth.uid() AND role='ORG_ADMIN' AND status='ACTIVE';
  INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at)
    VALUES(p_organisation_id,v_inviter,v_email,p_token_hash,clock_timestamp()+interval '24 hours') RETURNING id INTO v_id;
  INSERT INTO public.organisation_invitation_events(organisation_id,invitation_id,actor_id,event) VALUES(p_organisation_id,v_id,auth.uid(),'CREATED');
  RETURN v_id;
END $$;

CREATE FUNCTION public.list_tenant_admin_invitations(p_organisation_id uuid)
RETURNS TABLE(id uuid,email text,status text,created_at timestamptz,expires_at timestamptz,accepted_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT i.id,i.email,i.status,i.created_at,i.expires_at,i.accepted_at FROM public.organisation_admin_invitations i
    WHERE i.organisation_id=p_organisation_id ORDER BY i.created_at DESC LIMIT 100;
END $$;

CREATE FUNCTION public.revoke_tenant_admin_invitation(p_organisation_id uuid,p_invitation_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM 1 FROM public.organisations WHERE id=p_organisation_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND OR NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  UPDATE public.organisation_admin_invitations SET status='REVOKED',revoked_at=clock_timestamp()
    WHERE id=p_invitation_id AND organisation_id=p_organisation_id AND status='PENDING' RETURNING id INTO v_id;
  IF v_id IS NULL THEN RETURN false; END IF;
  INSERT INTO public.organisation_invitation_events(organisation_id,invitation_id,actor_id,event) VALUES(p_organisation_id,v_id,auth.uid(),'REVOKED');
  RETURN true;
END $$;

CREATE FUNCTION public.rotate_tenant_admin_invitation(p_organisation_id uuid,p_invitation_id uuid,p_token_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_inv public.organisation_admin_invitations; v_inviter uuid; v_count integer; v_is_admin boolean;
BEGIN
  PERFORM 1 FROM public.organisations WHERE id=p_organisation_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND OR p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  SELECT * INTO v_inv FROM public.organisation_admin_invitations WHERE id=p_invitation_id AND organisation_id=p_organisation_id FOR UPDATE;
  IF NOT FOUND OR v_inv.status NOT IN ('PENDING','EXPIRED') THEN RETURN NULL; END IF;
  v_is_admin:=public.is_organisation_admin(p_organisation_id);
  IF NOT v_is_admin AND NOT (public.is_platform_owner() AND v_inv.owner_inviter_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE='insufficient_privilege';
  END IF;
  INSERT INTO public.organisation_invitation_delivery_limits(organisation_id,window_started_at,request_count)
    VALUES(p_organisation_id,date_trunc('hour',clock_timestamp()),1)
    ON CONFLICT(organisation_id,window_started_at) DO UPDATE SET request_count=public.organisation_invitation_delivery_limits.request_count+1
    WHERE public.organisation_invitation_delivery_limits.request_count<10 RETURNING request_count INTO v_count;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v_is_admin THEN
    SELECT id INTO v_inviter FROM public.organisation_memberships WHERE organisation_id=p_organisation_id AND user_id=auth.uid() AND role='ORG_ADMIN' AND status='ACTIVE';
    UPDATE public.organisation_admin_invitations SET token_hash=p_token_hash,status='PENDING',expires_at=clock_timestamp()+interval '24 hours',inviter_membership_id=v_inviter,owner_inviter_id=NULL WHERE id=v_inv.id;
  ELSIF public.is_platform_owner() AND v_inv.owner_inviter_id IS NOT NULL THEN
    UPDATE public.organisation_admin_invitations SET token_hash=p_token_hash,status='PENDING',expires_at=clock_timestamp()+interval '24 hours',owner_inviter_id=auth.uid(),inviter_membership_id=NULL WHERE id=v_inv.id;
  ELSE RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE='insufficient_privilege'; END IF;
  INSERT INTO public.organisation_invitation_events(organisation_id,invitation_id,actor_id,event) VALUES(p_organisation_id,v_inv.id,auth.uid(),'RESENT');
  RETURN v_inv.email;
END $$;

REVOKE ALL ON FUNCTION public.submit_organisation_application(text,text,text,text,text,jsonb),public.owner_list_organisation_applications(),public.owner_decide_organisation_application(uuid,boolean,text,text,boolean),public.accept_organisation_admin_invitation(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_organisation_application(text,text,text,text,text,jsonb) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION public.owner_list_organisation_applications(),public.owner_decide_organisation_application(uuid,boolean,text,text,boolean),public.accept_organisation_admin_invitation(text) TO authenticated;
REVOKE ALL ON FUNCTION public.create_tenant_admin_invitation(uuid,text,text),public.list_tenant_admin_invitations(uuid),public.revoke_tenant_admin_invitation(uuid,uuid),public.rotate_tenant_admin_invitation(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_tenant_admin_invitation(uuid,text,text),public.list_tenant_admin_invitations(uuid),public.revoke_tenant_admin_invitation(uuid,uuid),public.rotate_tenant_admin_invitation(uuid,uuid,text) TO authenticated;
COMMIT;
