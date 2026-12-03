-- Student invitations and registration codes. Tokens are generated in the database,
-- returned once and stored only as hashes. No ordinary role can read the tables.
BEGIN;
CREATE TABLE public.student_enrolment_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  issuer_membership_id uuid NOT NULL,
  email text CHECK (email IS NULL OR (email=lower(trim(email)) AND length(email)<=254 AND email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  max_uses integer NOT NULL CHECK (max_uses BETWEEN 1 AND 100),
  uses integer NOT NULL DEFAULT 0 CHECK (uses BETWEEN 0 AND max_uses),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  FOREIGN KEY (organisation_id,issuer_membership_id) REFERENCES public.organisation_memberships(organisation_id,id) ON DELETE RESTRICT,
  CHECK (expires_at>created_at), CHECK (email IS NULL OR max_uses=1)
);
CREATE TABLE public.student_enrolment_attempts (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 10),
  PRIMARY KEY(user_id,window_started_at)
);
CREATE TABLE public.student_enrolment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  token_id uuid NOT NULL REFERENCES public.student_enrolment_tokens(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  event text NOT NULL CHECK (event IN ('CREATED','REVOKED','ACCEPTED')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.student_enrolment_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_enrolment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_enrolment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_enrolment_tokens,public.student_enrolment_attempts,public.student_enrolment_events FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.create_student_enrolment_token(p_organisation_id uuid,p_email text,p_max_uses integer)
RETURNS TABLE(id uuid,token text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,extensions AS $$
DECLARE v_member uuid; v_token text; v_id uuid; v_email text:=nullif(lower(trim(p_email)),'');
BEGIN
  PERFORM 1 FROM public.organisations WHERE organisations.id=p_organisation_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND OR NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  IF p_max_uses IS NULL OR p_max_uses NOT BETWEEN 1 AND 100 OR (v_email IS NOT NULL AND (p_max_uses<>1 OR length(v_email)>254 OR v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')) THEN RAISE EXCEPTION 'Invalid enrolment token'; END IF;
  IF (SELECT count(*) FROM public.student_enrolment_tokens t WHERE t.organisation_id=p_organisation_id AND t.created_at>clock_timestamp()-interval '1 hour')>=20 THEN RAISE EXCEPTION 'Enrolment issuance rate limit reached'; END IF;
  SELECT m.id INTO v_member FROM public.organisation_memberships m WHERE m.organisation_id=p_organisation_id AND m.user_id=auth.uid() AND m.role='ORG_ADMIN' AND m.status='ACTIVE';
  v_token:=encode(extensions.gen_random_bytes(32),'hex');
  INSERT INTO public.student_enrolment_tokens(organisation_id,issuer_membership_id,email,token_hash,max_uses,expires_at)
    VALUES(p_organisation_id,v_member,v_email,encode(extensions.digest(v_token,'sha256'),'hex'),p_max_uses,clock_timestamp()+interval '7 days') RETURNING student_enrolment_tokens.id INTO v_id;
  INSERT INTO public.student_enrolment_events(organisation_id,token_id,actor_id,event) VALUES(p_organisation_id,v_id,auth.uid(),'CREATED');
  RETURN QUERY SELECT v_id,v_token;
END $$;

CREATE FUNCTION public.list_student_enrolment_tokens(p_organisation_id uuid)
RETURNS TABLE(id uuid,email text,max_uses integer,uses integer,created_at timestamptz,expires_at timestamptz,revoked_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT t.id,t.email,t.max_uses,t.uses,t.created_at,t.expires_at,t.revoked_at FROM public.student_enrolment_tokens t WHERE t.organisation_id=p_organisation_id ORDER BY t.created_at DESC LIMIT 100;
END $$;

CREATE FUNCTION public.revoke_student_enrolment_token(p_organisation_id uuid,p_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  PERFORM 1 FROM public.organisations WHERE id=p_organisation_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND OR NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  UPDATE public.student_enrolment_tokens SET revoked_at=clock_timestamp() WHERE id=p_id AND organisation_id=p_organisation_id AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.student_enrolment_events(organisation_id,token_id,actor_id,event) VALUES(p_organisation_id,p_id,auth.uid(),'REVOKED');
  RETURN true;
END $$;

CREATE FUNCTION public.accept_student_enrolment_token(p_token text,p_student_id text,p_department text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,extensions AS $$
DECLARE t public.student_enrolment_tokens; m public.organisation_memberships; v_email text; v_hash text;
BEGIN
  IF NOT public.is_current_user_active_verified() THEN RETURN 'UNAVAILABLE'; END IF;
  INSERT INTO public.student_enrolment_attempts(user_id,window_started_at,attempts) VALUES(auth.uid(),date_trunc('minute',clock_timestamp()),1)
    ON CONFLICT(user_id,window_started_at) DO UPDATE SET attempts=public.student_enrolment_attempts.attempts+1 WHERE public.student_enrolment_attempts.attempts<10;
  IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' OR length(coalesce(p_student_id,''))>80 OR length(coalesce(p_department,''))>120 THEN RETURN 'UNAVAILABLE'; END IF;
  v_hash:=encode(extensions.digest(p_token,'sha256'),'hex');
  SELECT * INTO t FROM public.student_enrolment_tokens WHERE token_hash=v_hash;
  IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  -- Lock organisation first, matching issuance, revocation and membership updates.
  PERFORM 1 FROM public.organisations o JOIN public.organisation_settings s ON s.organisation_id=o.id
    WHERE o.id=t.organisation_id AND o.status='ACTIVE' AND s.student_registration_policy IN ('INVITATION_ONLY','APPROVAL_REQUIRED') FOR UPDATE OF o;
  IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  SELECT * INTO t FROM public.student_enrolment_tokens WHERE id=t.id AND token_hash=v_hash FOR UPDATE;
  IF NOT FOUND OR t.revoked_at IS NOT NULL OR t.expires_at<=clock_timestamp() OR t.uses>=t.max_uses THEN RETURN 'UNAVAILABLE'; END IF;
  SELECT lower(email) INTO v_email FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL AND deleted_at IS NULL AND (banned_until IS NULL OR banned_until<=clock_timestamp()) FOR SHARE;
  IF NOT FOUND OR (t.email IS NOT NULL AND t.email IS DISTINCT FROM v_email) THEN RETURN 'UNAVAILABLE'; END IF;
  PERFORM 1 FROM public.organisation_memberships im JOIN public.profiles p ON p.id=im.user_id JOIN auth.users u ON u.id=p.id
    WHERE im.id=t.issuer_membership_id AND im.organisation_id=t.organisation_id AND im.role='ORG_ADMIN' AND im.status='ACTIVE' AND p.is_active AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) FOR SHARE OF im,p,u;
  IF NOT FOUND THEN RETURN 'UNAVAILABLE'; END IF;
  SELECT * INTO m FROM public.organisation_memberships WHERE organisation_id=t.organisation_id AND user_id=auth.uid() FOR UPDATE;
  IF FOUND AND (m.status<>'PENDING' OR m.role<>'STUDENT') THEN RETURN 'UNAVAILABLE'; END IF;
  INSERT INTO public.organisation_memberships(organisation_id,user_id,role,status,joined_at,student_id_number,department,invited_by)
    VALUES(t.organisation_id,auth.uid(),'STUDENT','ACTIVE',clock_timestamp(),nullif(trim(p_student_id),''),nullif(trim(p_department),''),(SELECT user_id FROM public.organisation_memberships WHERE id=t.issuer_membership_id))
    ON CONFLICT(organisation_id,user_id) DO UPDATE SET status='ACTIVE',joined_at=clock_timestamp(),updated_at=clock_timestamp();
  UPDATE public.student_enrolment_tokens SET uses=uses+1 WHERE id=t.id;
  INSERT INTO public.student_enrolment_events(organisation_id,token_id,actor_id,event) VALUES(t.organisation_id,t.id,auth.uid(),'ACCEPTED');
  RETURN 'ACCEPTED';
END $$;
REVOKE ALL ON FUNCTION public.create_student_enrolment_token(uuid,text,integer),public.list_student_enrolment_tokens(uuid),public.revoke_student_enrolment_token(uuid,uuid),public.accept_student_enrolment_token(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_student_enrolment_token(uuid,text,integer),public.list_student_enrolment_tokens(uuid),public.revoke_student_enrolment_token(uuid,uuid),public.accept_student_enrolment_token(text,text,text) TO authenticated;
COMMIT;
