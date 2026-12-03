-- Additive foundation only. No application access or membership is granted.
BEGIN;

CREATE TABLE public.organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 200),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 80),
  organisation_type text NOT NULL CHECK (length(trim(organisation_type)) BETWEEN 2 AND 80),
  official_email text CHECK (official_email IS NULL OR (length(official_email) <= 254 AND official_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  website text CHECK (website IS NULL OR website ~* '^https?://[^[:space:]]+$'),
  contact_info jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(contact_info) = 'object'),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','REJECTED','SUSPENDED')),
  branding jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(branding) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  CHECK (status <> 'ACTIVE' OR approved_at IS NOT NULL)
);

CREATE TABLE public.platform_owners (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT
);

CREATE TABLE public.organisation_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role IN ('ORG_ADMIN','STUDENT')),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','SUSPENDED')),
  student_id_number text CHECK (student_id_number IS NULL OR length(student_id_number) <= 80),
  department text CHECK (department IS NULL OR length(department) <= 120),
  joined_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  invited_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approved_at timestamptz,
  UNIQUE (organisation_id, user_id),
  UNIQUE (organisation_id, id),
  CHECK (status <> 'ACTIVE' OR joined_at IS NOT NULL)
);
CREATE INDEX organisation_memberships_user_idx ON public.organisation_memberships(user_id, status);

CREATE TABLE public.organisation_settings (
  organisation_id uuid PRIMARY KEY REFERENCES public.organisations(id) ON DELETE RESTRICT,
  branding jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(branding) = 'object'),
  student_registration_policy text NOT NULL DEFAULT 'INVITATION_ONLY' CHECK (student_registration_policy IN ('DISABLED','INVITATION_ONLY','APPROVAL_REQUIRED','VERIFIED_DOMAIN')),
  verified_email_domains text[] NOT NULL DEFAULT '{}',
  invitations_required boolean NOT NULL DEFAULT true,
  ticket_numbering jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(ticket_numbering) = 'object'),
  workflow_settings jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(workflow_settings) = 'object'),
  attachment_retention_days integer CHECK (attachment_retention_days IS NULL OR attachment_retention_days > 0),
  notification_preferences jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(notification_preferences) = 'object'),
  ai_enabled boolean NOT NULL DEFAULT false,
  ai_configuration jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(ai_configuration) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.organisation_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid REFERENCES public.organisations(id) ON DELETE RESTRICT,
  organisation_details jsonb NOT NULL CHECK (jsonb_typeof(organisation_details) = 'object'),
  applicant_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  applicant_email text NOT NULL CHECK (length(trim(applicant_email)) BETWEEN 3 AND 254),
  proposed_admin_email text NOT NULL CHECK (length(trim(proposed_admin_email)) BETWEEN 3 AND 254),
  verification_status text NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING','VERIFIED','FAILED')),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.platform_owners(user_id) ON DELETE RESTRICT,
  CHECK (status = 'PENDING' OR (reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL)),
  CHECK (status <> 'REJECTED' OR length(trim(coalesce(rejection_reason,''))) > 0)
);
CREATE INDEX organisation_applications_status_idx ON public.organisation_applications(status, created_at);

CREATE TABLE public.organisation_admin_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  inviter_membership_id uuid NOT NULL,
  email text NOT NULL CHECK (email = lower(trim(email)) AND length(email) BETWEEN 3 AND 254),
  intended_role text NOT NULL DEFAULT 'ORG_ADMIN' CHECK (intended_role = 'ORG_ADMIN'),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','EXPIRED','REVOKED')),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (organisation_id, inviter_membership_id) REFERENCES public.organisation_memberships(organisation_id, id) ON DELETE RESTRICT,
  CHECK (expires_at > created_at),
  CHECK (status <> 'ACCEPTED' OR accepted_at IS NOT NULL),
  CHECK (status <> 'REVOKED' OR revoked_at IS NOT NULL)
);
CREATE UNIQUE INDEX organisation_admin_invitations_pending_idx ON public.organisation_admin_invitations(organisation_id, email) WHERE status = 'PENDING';

CREATE FUNCTION public.tenant_inviter_must_be_active_admin()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.organisation_memberships m
    JOIN public.organisations o ON o.id = m.organisation_id
    WHERE m.id = NEW.inviter_membership_id AND m.organisation_id = NEW.organisation_id
      AND m.role = 'ORG_ADMIN' AND m.status = 'ACTIVE' AND o.status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Invitation requires an active administrator in an active organisation';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tenant_inviter_must_be_active_admin() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tenant_inviter_check BEFORE INSERT OR UPDATE OF organisation_id, inviter_membership_id
ON public.organisation_admin_invitations FOR EACH ROW EXECUTE FUNCTION public.tenant_inviter_must_be_active_admin();

-- No policies: all anon/authenticated access is denied. Trusted provisioning is future work.
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_admin_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organisations, public.platform_owners, public.organisation_memberships, public.organisation_settings, public.organisation_applications, public.organisation_admin_invitations FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.organisations, public.platform_owners, public.organisation_memberships, public.organisation_settings, public.organisation_applications, public.organisation_admin_invitations TO service_role;

-- Fixed ID makes the seed deterministic; fail instead of adopting a conflicting slug.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.organisations WHERE slug = 'kalvium' AND id <> 'cf000000-0000-4000-8000-000000000001'::uuid) THEN
    RAISE EXCEPTION 'Kalvium slug already belongs to a different organisation';
  END IF;
  IF EXISTS (SELECT 1 FROM public.organisations WHERE id = 'cf000000-0000-4000-8000-000000000001'::uuid AND slug <> 'kalvium') THEN
    RAISE EXCEPTION 'Kalvium identifier already belongs to a different organisation';
  END IF;
END $$;
INSERT INTO public.organisations(id, name, slug, organisation_type, status)
VALUES ('cf000000-0000-4000-8000-000000000001', 'Kalvium', 'kalvium', 'educational', 'PENDING')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.organisation_settings(organisation_id)
VALUES ('cf000000-0000-4000-8000-000000000001') ON CONFLICT DO NOTHING;
COMMIT;
