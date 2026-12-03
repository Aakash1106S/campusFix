-- Run only in a verified disposable local Supabase database.
BEGIN;
DO $$ BEGIN
 IF has_function_privilege('anon','public.has_active_organisation_membership(uuid)','EXECUTE')
    OR has_function_privilege('anon','public.is_organisation_admin(uuid)','EXECUTE') THEN
   RAISE EXCEPTION 'Anonymous callers must not execute membership helpers';
 END IF;
END $$;
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
 ('40000000-0000-4000-8000-000000000001','helper-one@example.test',now(),'{}'),
 ('40000000-0000-4000-8000-000000000002','helper-two@example.test',now(),'{}');
INSERT INTO public.organisations(id,name,slug,organisation_type,status,approved_at) VALUES
 ('40000000-0000-4000-8000-000000000101','Helper A','helper-test-a','educational','ACTIVE',now()),
 ('40000000-0000-4000-8000-000000000102','Helper B','helper-test-b','educational','ACTIVE',now()),
 ('40000000-0000-4000-8000-000000000103','Helper C','helper-test-c','educational','SUSPENDED',now());
INSERT INTO public.organisation_memberships(organisation_id,user_id,role,status,joined_at) VALUES
 ('40000000-0000-4000-8000-000000000101','40000000-0000-4000-8000-000000000001','ORG_ADMIN','ACTIVE',now()),
 ('40000000-0000-4000-8000-000000000102','40000000-0000-4000-8000-000000000001','STUDENT','ACTIVE',now()),
 ('40000000-0000-4000-8000-000000000103','40000000-0000-4000-8000-000000000001','ORG_ADMIN','ACTIVE',now()),
 ('40000000-0000-4000-8000-000000000101','40000000-0000-4000-8000-000000000002','STUDENT','SUSPENDED',now());
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
DO $$
BEGIN
 IF NOT public.is_organisation_admin('40000000-0000-4000-8000-000000000101') THEN RAISE EXCEPTION 'Expected admin in A'; END IF;
 IF NOT public.has_active_organisation_membership('40000000-0000-4000-8000-000000000102') OR public.is_organisation_admin('40000000-0000-4000-8000-000000000102') THEN RAISE EXCEPTION 'Expected student in B'; END IF;
 IF public.has_active_organisation_membership('40000000-0000-4000-8000-000000000103') THEN RAISE EXCEPTION 'Suspended organisation allowed'; END IF;
 IF public.has_active_organisation_membership(gen_random_uuid()) THEN RAISE EXCEPTION 'Unknown organisation allowed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 IF public.has_active_organisation_membership('40000000-0000-4000-8000-000000000101') THEN RAISE EXCEPTION 'Suspended membership allowed'; END IF;
END $$;
RESET ROLE;
UPDATE auth.users SET banned_until=now()+interval '1 hour' WHERE id='40000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
 IF public.is_organisation_admin('40000000-0000-4000-8000-000000000101') OR public.has_active_organisation_membership('40000000-0000-4000-8000-000000000102') THEN RAISE EXCEPTION 'Globally banned user allowed'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
