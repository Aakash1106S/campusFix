-- Preparation only: existing application policies are deliberately unchanged.
-- Do not expose a second tenant until the coordinated authorization cutover.
BEGIN;

CREATE FUNCTION public.has_active_organisation_membership(p_organisation_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.organisation_memberships m
    JOIN public.organisations o ON o.id = m.organisation_id
    JOIN public.profiles p ON p.id = m.user_id
    JOIN auth.users u ON u.id = m.user_id
    WHERE m.organisation_id = p_organisation_id
      AND m.user_id = auth.uid()
      AND m.status = 'ACTIVE'
      AND o.status = 'ACTIVE'
      AND p.is_active IS TRUE
      AND u.email_confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
  );
$$;

CREATE FUNCTION public.is_organisation_admin(p_organisation_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth AS $$
  SELECT public.has_active_organisation_membership(p_organisation_id) AND EXISTS (
    SELECT 1 FROM public.organisation_memberships m
    WHERE m.organisation_id = p_organisation_id AND m.user_id = auth.uid()
      AND m.role = 'ORG_ADMIN' AND m.status = 'ACTIVE'
  );
$$;

ALTER FUNCTION public.has_active_organisation_membership(uuid) OWNER TO postgres;
ALTER FUNCTION public.is_organisation_admin(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.has_active_organisation_membership(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_organisation_admin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_active_organisation_membership(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_organisation_admin(uuid) TO authenticated, service_role;
COMMIT;
