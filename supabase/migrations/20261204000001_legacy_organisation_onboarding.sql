BEGIN;

CREATE OR REPLACE FUNCTION public.tenant_inviter_must_be_active_admin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
BEGIN
  IF NEW.owner_inviter_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.platform_owners po JOIN public.profiles p ON p.id=po.user_id JOIN auth.users u ON u.id=p.id
      JOIN public.organisations o ON o.id=NEW.organisation_id
      WHERE po.user_id=NEW.owner_inviter_id AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
        AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) AND (
      o.status='ACTIVE'
      OR (
        o.status='PENDING'
        AND NOT EXISTS (
          SELECT 1
          FROM public.organisation_memberships m
          WHERE m.organisation_id=o.id
            AND m.role='ORG_ADMIN'
        )
      )
    )) THEN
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
END $function$;

CREATE OR REPLACE FUNCTION public.accept_organisation_admin_invitation(p_token text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'extensions'
AS $function$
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
  PERFORM 1 FROM public.organisations WHERE id=inv.organisation_id
    AND (
      status='ACTIVE'
      OR (
        status='PENDING'
        AND inv.owner_inviter_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM public.organisation_memberships m
          WHERE m.organisation_id=inv.organisation_id
            AND m.role='ORG_ADMIN'
        )
      )
    ) FOR UPDATE;
  IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  SELECT * INTO inv FROM public.organisation_admin_invitations WHERE id=inv.id AND token_hash=v_hash FOR UPDATE;
  IF NOT FOUND OR inv.status<>'PENDING'
      OR inv.expires_at<=clock_timestamp()
    THEN RETURN 'UNAVAILABLE'; END IF;

    IF EXISTS (
      SELECT 1 FROM public.organisations o
      WHERE o.id=inv.organisation_id
        AND o.status='PENDING'
    ) AND (
      inv.owner_inviter_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.organisation_memberships m
        WHERE m.organisation_id=inv.organisation_id
          AND m.role='ORG_ADMIN'
      )
    ) THEN RETURN 'UNAVAILABLE'; END IF;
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
END $function$;


CREATE OR REPLACE FUNCTION public.owner_invite_first_admin(
  p_organisation_id uuid,
  p_email text,
  p_token_hash text,
  p_verified boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  v_email text := lower(trim(p_email));
  v_id uuid;
BEGIN
  IF NOT public.is_platform_owner() THEN
    RAISE EXCEPTION 'Platform owner required'
      USING ERRCODE='insufficient_privilege';
  END IF;

  IF p_verified IS DISTINCT FROM true
    OR v_email IS NULL
    OR length(v_email)>254
    OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    OR p_token_hash IS NULL
    OR p_token_hash !~ '^[0-9a-f]{64}$'
  THEN
    RAISE EXCEPTION 'Invalid invitation or verification'
      USING ERRCODE='check_violation';
  END IF;

  PERFORM 1 FROM public.organisations
  WHERE id=p_organisation_id
    AND status='PENDING'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending organisation required';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organisation_settings
    WHERE organisation_id=p_organisation_id
  ) THEN
    RAISE EXCEPTION 'Organisation settings required';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.organisation_memberships
    WHERE organisation_id=p_organisation_id
      AND role='ORG_ADMIN'
  ) THEN
    RAISE EXCEPTION 'Administrator already exists';
  END IF;

  IF (
    SELECT count(*)
    FROM public.organisation_admin_invitations
    WHERE organisation_id=p_organisation_id
      AND created_at>clock_timestamp()-interval '1 hour'
  )>=10 THEN
    RAISE EXCEPTION 'Invitation rate limit reached';
  END IF;

  WITH revoked AS (
    UPDATE public.organisation_admin_invitations
    SET status='REVOKED', revoked_at=clock_timestamp()
    WHERE organisation_id=p_organisation_id
      AND status='PENDING'
    RETURNING id
  )
  INSERT INTO public.organisation_invitation_events(
    organisation_id, invitation_id, actor_id, event
  )
  SELECT p_organisation_id, id, auth.uid(), 'REVOKED'
  FROM revoked;

  INSERT INTO public.organisation_admin_invitations(
    organisation_id, owner_inviter_id,
    email, token_hash, expires_at
  )
  VALUES (
    p_organisation_id, auth.uid(),
    v_email, p_token_hash,
    clock_timestamp()+interval '24 hours'
  )
  RETURNING id INTO v_id;

  INSERT INTO public.organisation_invitation_events(
    organisation_id, invitation_id, actor_id, event
  )
  VALUES (
    p_organisation_id, v_id, auth.uid(), 'CREATED'
  );

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION
public.owner_invite_first_admin(uuid,text,text,boolean)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
public.owner_invite_first_admin(uuid,text,text,boolean)
TO authenticated;

COMMIT;
