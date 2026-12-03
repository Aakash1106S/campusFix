-- Phase 3 transition. Existing global authorization remains in force.
-- Review the actual target schema and ownership before applying anywhere.
BEGIN;

-- Freeze legacy writers while the snapshot, membership and ownership checks run.
LOCK TABLE auth.users, public.profiles, public.organisations, public.organisation_memberships,
  public.issues, public.assignments, public.issue_updates, public.issue_groups,
  public.issue_group_members, public.notifications, public.categories,
  public.campus_locations, public.ticket_counters IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE phase3_legacy_counts (table_name text PRIMARY KEY, row_count bigint NOT NULL) ON COMMIT DROP;
DO $$
DECLARE v_table text; v_count bigint;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['profiles','issues','assignments','issue_updates','issue_groups','issue_group_members','notifications','categories','campus_locations','ticket_counters'] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', v_table) INTO v_count;
    INSERT INTO phase3_legacy_counts VALUES (v_table,v_count);
  END LOOP;
END $$;

DO $$
DECLARE
  v_kalvium constant uuid := 'cf000000-0000-4000-8000-000000000001';
  v_table text;
BEGIN
  IF (SELECT count(*) FROM public.organisations) <> 1 OR NOT EXISTS (
    SELECT 1 FROM public.organisations WHERE id = v_kalvium AND slug = 'kalvium'
  ) THEN
    RAISE EXCEPTION 'Expected the sole organisation to be Kalvium; manual ownership review required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organisation_settings WHERE organisation_id = v_kalvium AND invitations_required AND student_registration_policy IN ('DISABLED','INVITATION_ONLY')) THEN
    RAISE EXCEPTION 'Kalvium settings missing or registration defaults are unsafe';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p LEFT JOIN auth.users u ON u.id = p.id WHERE u.id IS NULL OR p.role NOT IN ('STUDENT','ADMIN') OR lower(p.email) IS DISTINCT FROM lower(u.email)) THEN
    RAISE EXCEPTION 'Orphaned or unsupported profiles require manual review';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.organisation_memberships m JOIN public.profiles p ON p.id = m.user_id
    JOIN auth.users u ON u.id = p.id
    WHERE m.organisation_id = v_kalvium AND (
      m.role <> CASE WHEN p.role = 'ADMIN' THEN 'ORG_ADMIN' ELSE 'STUDENT' END
      OR m.status <> CASE WHEN NOT p.is_active OR u.deleted_at IS NOT NULL OR (u.banned_until IS NOT NULL AND u.banned_until > now()) THEN 'SUSPENDED'
                          WHEN u.email_confirmed_at IS NULL THEN 'PENDING' ELSE 'ACTIVE' END
      OR m.student_id_number IS DISTINCT FROM p.student_id_number OR m.department IS DISTINCT FROM p.department)
  ) OR EXISTS (SELECT 1 FROM public.organisation_memberships WHERE organisation_id <> v_kalvium) THEN
    RAISE EXCEPTION 'Existing memberships conflict with legacy ownership or roles';
  END IF;
  FOREACH v_table IN ARRAY ARRAY['issues','assignments','issue_updates','issue_groups','issue_group_members','notifications','categories','campus_locations','ticket_counters'] LOOP
    IF to_regclass('public.' || v_table) IS NULL THEN
      RAISE EXCEPTION 'Required legacy table % is missing', v_table;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = v_table AND column_name = 'organisation_id') THEN
      RAISE EXCEPTION 'Unexpected pre-existing organisation_id on %; reconcile schema first', v_table;
    END IF;
  END LOOP;
END $$;

-- Existing legacy users become members; this does not change Auth accounts or profile roles.
-- Ineligible identities never receive an ACTIVE membership.
INSERT INTO public.organisation_memberships(organisation_id,user_id,role,status,student_id_number,department,joined_at)
SELECT 'cf000000-0000-4000-8000-000000000001'::uuid, p.id,
  CASE WHEN p.role = 'ADMIN' THEN 'ORG_ADMIN' ELSE 'STUDENT' END,
  CASE WHEN NOT p.is_active OR u.deleted_at IS NOT NULL OR (u.banned_until IS NOT NULL AND u.banned_until > now()) THEN 'SUSPENDED'
       WHEN u.email_confirmed_at IS NULL THEN 'PENDING' ELSE 'ACTIVE' END,
  p.student_id_number, p.department, p.created_at
FROM public.profiles p JOIN auth.users u ON u.id = p.id
ON CONFLICT (organisation_id,user_id) DO NOTHING;

-- Fast column defaults stamp only pre-existing legacy rows without UPDATE triggers.
-- The defaults are removed in this same transaction; future legacy writes remain NULL.
DO $$
DECLARE v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['issues','assignments','issue_updates','issue_groups','issue_group_members','notifications','categories','campus_locations','ticket_counters'] LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN organisation_id uuid DEFAULT %L::uuid REFERENCES public.organisations(id)', v_table, 'cf000000-0000-4000-8000-000000000001');
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN organisation_id DROP DEFAULT', v_table);
    EXECUTE format('CREATE INDEX %I ON public.%I (organisation_id)', v_table || '_organisation_id_idx', v_table);
  END LOOP;
END $$;

ALTER TABLE public.issues ADD CONSTRAINT issues_organisation_id_id_key UNIQUE (organisation_id,id);
ALTER TABLE public.categories ADD CONSTRAINT categories_organisation_code_key UNIQUE (organisation_id,code);
ALTER TABLE public.campus_locations ADD CONSTRAINT locations_organisation_place_key UNIQUE (organisation_id,building,floor,room_or_area);
ALTER TABLE public.issue_groups ADD CONSTRAINT groups_organisation_id_id_key UNIQUE (organisation_id,id);
ALTER TABLE public.ticket_counters ADD CONSTRAINT counters_organisation_year_key UNIQUE (organisation_id,year);
ALTER TABLE public.issues ADD CONSTRAINT issues_organisation_ticket_key UNIQUE (organisation_id,ticket_number);

ALTER TABLE public.issues ADD CONSTRAINT issues_organisation_reporter_fkey FOREIGN KEY (organisation_id,reporter_id) REFERENCES public.organisation_memberships(organisation_id,user_id);
ALTER TABLE public.issues ADD CONSTRAINT issues_organisation_category_fkey FOREIGN KEY (organisation_id,category) REFERENCES public.categories(organisation_id,code);
ALTER TABLE public.issues ADD CONSTRAINT issues_organisation_ai_category_fkey FOREIGN KEY (organisation_id,ai_suggested_category) REFERENCES public.categories(organisation_id,code);
ALTER TABLE public.assignments ADD CONSTRAINT assignments_organisation_issue_fkey FOREIGN KEY (organisation_id,issue_id) REFERENCES public.issues(organisation_id,id);
ALTER TABLE public.issue_updates ADD CONSTRAINT updates_organisation_issue_fkey FOREIGN KEY (organisation_id,issue_id) REFERENCES public.issues(organisation_id,id);
ALTER TABLE public.issue_groups ADD CONSTRAINT groups_organisation_primary_issue_fkey FOREIGN KEY (organisation_id,primary_issue_id) REFERENCES public.issues(organisation_id,id);
ALTER TABLE public.issue_group_members ADD CONSTRAINT group_members_organisation_issue_fkey FOREIGN KEY (organisation_id,issue_id) REFERENCES public.issues(organisation_id,id);
ALTER TABLE public.issue_group_members ADD CONSTRAINT group_members_organisation_group_fkey FOREIGN KEY (organisation_id,group_id) REFERENCES public.issue_groups(organisation_id,id);
ALTER TABLE public.notifications ADD CONSTRAINT notifications_organisation_issue_fkey FOREIGN KEY (organisation_id,issue_id) REFERENCES public.issues(organisation_id,id);
ALTER TABLE public.notifications ADD CONSTRAINT notifications_organisation_recipient_fkey FOREIGN KEY (organisation_id,user_id) REFERENCES public.organisation_memberships(organisation_id,user_id);

-- Browser sessions cannot supply or change ownership during the global-auth transition.
CREATE FUNCTION public.protect_transition_organisation_id() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    IF TG_OP = 'INSERT' AND NEW.organisation_id IS NOT NULL THEN
      RAISE EXCEPTION 'Tenant ownership is not client assignable during transition' USING ERRCODE = 'insufficient_privilege';
    ELSIF TG_OP = 'UPDATE' AND NEW.organisation_id IS DISTINCT FROM OLD.organisation_id THEN
      RAISE EXCEPTION 'Tenant ownership is immutable for browser sessions' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  -- Legacy catalog writes must remain usable by pre-existing Kalvium issues.
  -- Fail closed as soon as another organisation exists; remove at tenant cutover.
  IF TG_OP = 'INSERT' AND NEW.organisation_id IS NULL AND TG_TABLE_NAME IN ('categories','campus_locations') THEN
    IF (SELECT count(*) FROM public.organisations) <> 1 OR NOT EXISTS (
      SELECT 1 FROM public.organisations WHERE id = 'cf000000-0000-4000-8000-000000000001'::uuid AND slug = 'kalvium'
    ) THEN
      RAISE EXCEPTION 'Legacy catalog compatibility requires exactly one Kalvium organisation';
    END IF;
    NEW.organisation_id := 'cf000000-0000-4000-8000-000000000001'::uuid;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.protect_transition_organisation_id() FROM PUBLIC, anon, authenticated;
DO $$
DECLARE v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['issues','assignments','issue_updates','issue_groups','issue_group_members','notifications','categories','campus_locations','ticket_counters'] LOOP
    EXECUTE format('CREATE TRIGGER tr_protect_transition_organisation_id BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.protect_transition_organisation_id()', v_table);
  END LOOP;
END $$;
DO $$
DECLARE v_row record; v_count bigint;
BEGIN
  FOR v_row IN SELECT * FROM phase3_legacy_counts LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', v_row.table_name) INTO v_count;
    IF v_count <> v_row.row_count THEN
      RAISE EXCEPTION 'Row count changed for % during migration', v_row.table_name;
    END IF;
  END LOOP;
END $$;
COMMIT;
