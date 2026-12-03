BEGIN;
-- Legacy profile student identifiers belong to the first organisation. Access
-- tenant-specific values through the membership-checked functions instead.
REVOKE SELECT ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, email, full_name, role, is_active, phone_number, avatar_url, created_at, updated_at)
  ON public.profiles TO authenticated;
COMMIT;
