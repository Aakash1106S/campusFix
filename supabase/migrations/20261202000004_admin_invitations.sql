-- Administrator invitation workflow.
-- Prepared for review only; do not apply to a hosted database without approval.

CREATE TABLE public.admin_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL CHECK (email = lower(email)),
  full_name TEXT NOT NULL,
  invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  token_hash TEXT NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED')),
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (status <> 'ACCEPTED' OR accepted_at IS NOT NULL),
  CHECK (status <> 'REVOKED' OR revoked_at IS NOT NULL)
);

CREATE UNIQUE INDEX admin_invitations_one_pending_per_email
  ON public.admin_invitations (email)
  WHERE status = 'PENDING';

CREATE INDEX admin_invitations_created_at_idx
  ON public.admin_invitations (created_at DESC);

ALTER TABLE public.admin_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_invitations FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.admin_invitations TO service_role;

CREATE OR REPLACE FUNCTION public.enforce_invitation_only_admin_role_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
     AND NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Profile role changes require trusted provisioning.';
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.enforce_invitation_only_admin_role_changes() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enforce_invitation_only_admin_role_changes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_invitation_only_admin_role_changes() TO service_role;

DROP TRIGGER IF EXISTS tr_invitation_only_admin_role_changes ON public.profiles;
CREATE TRIGGER tr_invitation_only_admin_role_changes
  BEFORE UPDATE OF role ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_invitation_only_admin_role_changes();

CREATE OR REPLACE FUNCTION public.create_admin_invitation(
  p_email TEXT,
  p_full_name TEXT,
  p_invited_by UUID,
  p_token_hash TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_email TEXT := lower(trim(p_email));
  v_invitation_id UUID;
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Service context required.';
  END IF;

  IF v_email = '' OR trim(p_full_name) = ''
     OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid invitation data.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.id = p_invited_by
      AND p.role = 'ADMIN'
      AND p.is_active IS TRUE
      AND u.email_confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= clock_timestamp())
  ) THEN
    RAISE EXCEPTION 'An active administrator must issue invitations.';
  END IF;

  UPDATE public.admin_invitations
  SET status = 'EXPIRED',
      updated_at = clock_timestamp()
  WHERE email = v_email
    AND status = 'PENDING'
    AND expires_at <= clock_timestamp();

  IF EXISTS (
    SELECT 1
    FROM public.admin_invitations
    WHERE email = v_email AND status = 'PENDING'
  ) THEN
    RAISE EXCEPTION 'A pending invitation already exists for this email.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM auth.users
    WHERE lower(email) = v_email
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'An account already exists for this email. Manage the existing account instead.';
  END IF;

  INSERT INTO public.admin_invitations (
    email,
    full_name,
    invited_by,
    token_hash,
    expires_at
  )
  VALUES (
    v_email,
    left(trim(p_full_name), 100),
    p_invited_by,
    p_token_hash,
    clock_timestamp() + INTERVAL '24 hours'
  )
  RETURNING id INTO v_invitation_id;

  RETURN v_invitation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.attach_admin_invitation_user(
  p_invitation_id UUID,
  p_invited_by UUID,
  p_auth_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_invitation public.admin_invitations%ROWTYPE;
  v_user_email TEXT;
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Service context required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.id = p_invited_by
      AND p.role = 'ADMIN'
      AND p.is_active IS TRUE
      AND u.email_confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= clock_timestamp())
  ) THEN
    RAISE EXCEPTION 'An active administrator must issue invitations.';
  END IF;

  SELECT * INTO v_invitation
  FROM public.admin_invitations
  WHERE id = p_invitation_id
    AND invited_by = p_invited_by
  FOR UPDATE;

  IF NOT FOUND
     OR v_invitation.status <> 'PENDING'
     OR v_invitation.expires_at <= clock_timestamp()
     OR v_invitation.auth_user_id IS NOT NULL THEN
    RETURN FALSE;
  END IF;

  SELECT lower(email) INTO v_user_email
  FROM auth.users
  WHERE id = p_auth_user_id AND deleted_at IS NULL;

  IF v_user_email IS NULL OR v_user_email <> v_invitation.email THEN
    RETURN FALSE;
  END IF;

  UPDATE public.profiles
  SET is_active = FALSE,
      updated_at = clock_timestamp()
  WHERE id = p_auth_user_id
    AND lower(email) = v_invitation.email
    AND role = 'STUDENT';

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  UPDATE public.admin_invitations
  SET auth_user_id = p_auth_user_id,
      updated_at = clock_timestamp()
  WHERE id = p_invitation_id;

  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_admin_invitation_statuses(p_actor_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_updated INTEGER := 0;
  v_count INTEGER := 0;
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Service context required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.id = p_actor_id
      AND p.role = 'ADMIN'
      AND p.is_active IS TRUE
      AND u.email_confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= clock_timestamp())
  ) THEN
    RAISE EXCEPTION 'An active administrator is required.';
  END IF;

  UPDATE public.admin_invitations
  SET status = 'EXPIRED',
      updated_at = clock_timestamp()
  WHERE status = 'PENDING'
    AND expires_at <= clock_timestamp();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_updated := v_updated + v_count;

  UPDATE public.admin_invitations i
  SET status = 'REVOKED',
      revoked_at = clock_timestamp(),
      updated_at = clock_timestamp()
  WHERE i.status = 'PENDING'
    AND NOT EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN auth.users u ON u.id = p.id
      WHERE p.id = i.invited_by
        AND p.role = 'ADMIN'
        AND p.is_active IS TRUE
        AND u.email_confirmed_at IS NOT NULL
        AND u.deleted_at IS NULL
        AND (u.banned_until IS NULL OR u.banned_until <= clock_timestamp())
    );
  GET DIAGNOSTICS v_count = ROW_COUNT;
  v_updated := v_updated + v_count;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_admin_invitation(
  p_invitation_id UUID,
  p_actor_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_invitation public.admin_invitations%ROWTYPE;
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Service context required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.id = p_actor_id
      AND p.role = 'ADMIN'
      AND p.is_active IS TRUE
      AND u.email_confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= clock_timestamp())
  ) THEN
    RAISE EXCEPTION 'An active administrator is required.';
  END IF;

  SELECT * INTO v_invitation
  FROM public.admin_invitations
  WHERE id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'NOT_FOUND';
  END IF;

  IF v_invitation.status <> 'PENDING' THEN
    RETURN v_invitation.status;
  END IF;

  IF v_invitation.expires_at <= clock_timestamp() THEN
    UPDATE public.admin_invitations
    SET status = 'EXPIRED',
        updated_at = clock_timestamp()
    WHERE id = p_invitation_id;
    RETURN 'EXPIRED';
  END IF;

  UPDATE public.admin_invitations
  SET status = 'REVOKED',
      revoked_at = clock_timestamp(),
      updated_at = clock_timestamp()
  WHERE id = p_invitation_id;

  RETURN 'REVOKED';
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_admin_invitation(
  p_token_hash TEXT,
  p_auth_user_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  v_invitation public.admin_invitations%ROWTYPE;
  v_auth_user auth.users%ROWTYPE;
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Service context required.';
  END IF;

  SELECT * INTO v_invitation
  FROM public.admin_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'NOT_FOUND';
  END IF;

  IF v_invitation.status = 'ACCEPTED' THEN
    RETURN 'ALREADY_ACCEPTED';
  END IF;

  IF v_invitation.status <> 'PENDING' THEN
    RETURN v_invitation.status;
  END IF;

  IF v_invitation.expires_at <= clock_timestamp() THEN
    UPDATE public.admin_invitations
    SET status = 'EXPIRED',
        updated_at = clock_timestamp()
    WHERE id = v_invitation.id;
    RETURN 'EXPIRED';
  END IF;

  IF v_invitation.auth_user_id IS NULL
     OR v_invitation.auth_user_id <> p_auth_user_id THEN
    RETURN 'USER_MISMATCH';
  END IF;

  SELECT * INTO v_auth_user
  FROM auth.users
  WHERE id = p_auth_user_id;

  IF NOT FOUND
     OR v_auth_user.email_confirmed_at IS NULL
     OR v_auth_user.deleted_at IS NOT NULL
     OR lower(v_auth_user.email) <> v_invitation.email THEN
    RETURN 'EMAIL_NOT_VERIFIED';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.id = v_invitation.invited_by
      AND p.role = 'ADMIN'
      AND p.is_active IS TRUE
      AND u.email_confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= clock_timestamp())
  ) THEN
    UPDATE public.admin_invitations
    SET status = 'REVOKED',
        revoked_at = clock_timestamp(),
        updated_at = clock_timestamp()
    WHERE id = v_invitation.id;
    RETURN 'INVITER_REVOKED';
  END IF;

  UPDATE public.profiles
  SET role = 'ADMIN',
      is_active = TRUE,
      full_name = v_invitation.full_name,
      updated_at = clock_timestamp()
  WHERE id = p_auth_user_id
    AND lower(email) = v_invitation.email
    AND role = 'STUDENT'
    AND is_active IS FALSE;

  IF NOT FOUND THEN
    RETURN 'PROFILE_UNAVAILABLE';
  END IF;

  UPDATE public.admin_invitations
  SET status = 'ACCEPTED',
      accepted_at = clock_timestamp(),
      updated_at = clock_timestamp()
  WHERE id = v_invitation.id;

  RETURN 'ACCEPTED';
END;
$$;

ALTER TABLE public.admin_invitations OWNER TO postgres;
ALTER FUNCTION public.create_admin_invitation(TEXT, TEXT, UUID, TEXT) OWNER TO postgres;
ALTER FUNCTION public.attach_admin_invitation_user(UUID, UUID, UUID) OWNER TO postgres;
ALTER FUNCTION public.refresh_admin_invitation_statuses(UUID) OWNER TO postgres;
ALTER FUNCTION public.revoke_admin_invitation(UUID, UUID) OWNER TO postgres;
ALTER FUNCTION public.accept_admin_invitation(TEXT, UUID) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.create_admin_invitation(TEXT, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.attach_admin_invitation_user(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_admin_invitation_statuses(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.revoke_admin_invitation(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.accept_admin_invitation(TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_admin_invitation(TEXT, TEXT, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.attach_admin_invitation_user(UUID, UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.refresh_admin_invitation_statuses(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.revoke_admin_invitation(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.accept_admin_invitation(TEXT, UUID) TO service_role;
