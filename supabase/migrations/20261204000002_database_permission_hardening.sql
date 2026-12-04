BEGIN;

-- Remove administrative table privileges from application roles.
REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN
ON ALL TABLES IN SCHEMA public
FROM PUBLIC, anon, authenticated, service_role;

-- Prevent unnecessary administrative privileges on future tables.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN
ON TABLES FROM PUBLIC, anon, authenticated, service_role;

-- Restrict direct profile updates to required registration fields.
REVOKE UPDATE ON public.profiles
FROM PUBLIC, anon, authenticated;

REVOKE UPDATE (
    id,
    email,
    full_name,
    role,
    phone_number,
    student_id_number,
    department,
    avatar_url,
    created_at,
    updated_at,
    is_active
)
ON public.profiles
FROM PUBLIC, anon, authenticated;

GRANT UPDATE (full_name, phone_number)
ON public.profiles
TO authenticated;

-- Preserve existing RLS policies, security triggers,
-- column-level SELECT grants and RPC permissions.

COMMIT;
