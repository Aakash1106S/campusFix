-- Control-plane check only. Does not grant access to organisation complaints.
BEGIN;
CREATE FUNCTION public.is_platform_owner()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.platform_owners po
    JOIN public.profiles p ON p.id = po.user_id
    JOIN auth.users u ON u.id = po.user_id
    WHERE po.user_id = auth.uid() AND p.is_active IS TRUE
      AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
  );
$$;
ALTER FUNCTION public.is_platform_owner() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_platform_owner() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_platform_owner() TO authenticated, service_role;
COMMIT;
