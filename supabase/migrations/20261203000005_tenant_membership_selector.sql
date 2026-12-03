-- Read-only selector foundation; does not change existing authorization policies.
BEGIN;
CREATE FUNCTION public.current_user_organisations()
RETURNS TABLE(organisation_id uuid, slug text, organisation_name text,
  organisation_status text, membership_status text, membership_role text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth AS $$
  SELECT o.id, o.slug, o.name, o.status, m.status, m.role
  FROM public.organisation_memberships m
  JOIN public.organisations o ON o.id = m.organisation_id
  JOIN public.profiles p ON p.id = m.user_id
  JOIN auth.users u ON u.id = m.user_id
  WHERE m.user_id = auth.uid() AND auth.uid() IS NOT NULL
    AND p.is_active IS TRUE AND u.email_confirmed_at IS NOT NULL
    AND u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
  ORDER BY o.name, o.id;
$$;
ALTER FUNCTION public.current_user_organisations() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.current_user_organisations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_organisations() TO authenticated, service_role;
COMMIT;
