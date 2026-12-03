-- Run only in an isolated disposable database after the foundation migration.
BEGIN;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['organisations','organisation_memberships','platform_owners','organisation_settings','organisation_applications','organisation_admin_invitations'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = t AND c.relrowsecurity) THEN
      RAISE EXCEPTION 'RLS missing on %', t;
    END IF;
    IF has_table_privilege('anon', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE') THEN
      RAISE EXCEPTION 'Unexpected browser privilege on %', t;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM public.organisations WHERE slug = 'kalvium' AND status = 'PENDING') <> 1 THEN
    RAISE EXCEPTION 'Missing Kalvium foundation';
  END IF;
  BEGIN
    INSERT INTO public.organisations(name,slug,organisation_type) VALUES ('Duplicate','kalvium','education');
    RAISE EXCEPTION 'Duplicate slug accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.organisation_memberships(organisation_id,user_id,role) VALUES (gen_random_uuid(),gen_random_uuid(),'INVALID');
    RAISE EXCEPTION 'Invalid role accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;

DO $$
DECLARE
  u uuid := gen_random_uuid(); a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  m uuid := gen_random_uuid(); student uuid := gen_random_uuid();
BEGIN
  IF EXISTS (SELECT 1 FROM public.platform_owners) THEN RAISE EXCEPTION 'Unexpected seeded platform owner'; END IF;
  INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
    (u, 'tenant-test-' || u || '@example.test', '{}'::jsonb);
  INSERT INTO public.organisations(id,name,slug,organisation_type,status,approved_at) VALUES
    (a,'Test A','test-a-' || a,'education','ACTIVE',now()),
    (b,'Test B','test-b-' || b,'education','ACTIVE',now());
  BEGIN
    INSERT INTO public.organisations(name,slug,organisation_type,status) VALUES ('Bad','bad-status','education','INVALID');
    RAISE EXCEPTION 'Invalid organisation status accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO public.organisation_memberships(id,organisation_id,user_id,role,status,joined_at) VALUES
    (m,a,u,'ORG_ADMIN','ACTIVE',now()), (student,b,u,'STUDENT','ACTIVE',now());
  BEGIN
    INSERT INTO public.organisation_memberships(organisation_id,user_id,role,status) VALUES (a,u,'STUDENT','INVALID');
    RAISE EXCEPTION 'Invalid membership status accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.organisation_memberships(organisation_id,user_id,role) VALUES (a,u,'STUDENT');
    RAISE EXCEPTION 'Duplicate membership accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.organisation_memberships(organisation_id,user_id,role) VALUES (gen_random_uuid(),u,'STUDENT');
    RAISE EXCEPTION 'Invalid organisation accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.organisation_memberships(organisation_id,user_id,role) VALUES (a,gen_random_uuid(),'STUDENT');
    RAISE EXCEPTION 'Invalid user accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  INSERT INTO public.platform_owners(user_id) VALUES (u);
  INSERT INTO public.organisation_applications(organisation_details,applicant_email,proposed_admin_email)
    VALUES ('{}','applicant@example.test','admin@example.test');
  IF (SELECT count(*) FROM public.organisation_memberships WHERE user_id = u) <> 2 THEN
    RAISE EXCEPTION 'Application unexpectedly changed memberships';
  END IF;
  BEGIN
    INSERT INTO public.organisation_applications(organisation_details,applicant_email,proposed_admin_email,status)
      VALUES ('{}','applicant@example.test','admin@example.test','INVALID');
    RAISE EXCEPTION 'Invalid application status accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.organisation_applications(organisation_details,applicant_email,proposed_admin_email,status)
      VALUES ('{}','applicant@example.test','admin@example.test','APPROVED');
    RAISE EXCEPTION 'Unreviewed approval accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at)
    VALUES (a,m,'admin@example.test',repeat('a',64),now()+interval '1 day');
  BEGIN
    INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at)
      VALUES (a,m,'admin@example.test',repeat('b',64),now()+interval '1 day');
    RAISE EXCEPTION 'Duplicate pending invitation accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at)
      VALUES (a,student,'x@example.test',repeat('c',64),now()+interval '1 day');
    RAISE EXCEPTION 'Cross-organisation inviter accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'Cross-organisation inviter accepted' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at)
      VALUES (b,student,'x@example.test',repeat('d',64),now()+interval '1 day');
    RAISE EXCEPTION 'Student inviter accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'Student inviter accepted' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at)
      VALUES (a,m,'bad@example.test','invalid',now()+interval '1 day');
    RAISE EXCEPTION 'Invalid hash accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at,status)
      VALUES (a,m,'state@example.test',repeat('f',64),now()+interval '1 day','INVALID');
    RAISE EXCEPTION 'Invalid invitation status accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at)
      VALUES (a,m,'past@example.test',repeat('e',64),now()-interval '1 day');
    RAISE EXCEPTION 'Past expiry accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  UPDATE public.organisation_memberships SET status='SUSPENDED' WHERE id=m;
  BEGIN
    INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at)
      VALUES (a,m,'inactive@example.test',repeat('f',64),now()+interval '1 day');
    RAISE EXCEPTION 'Inactive inviter accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'Inactive inviter accepted' THEN RAISE; END IF;
  END;
  UPDATE public.organisation_memberships SET status='ACTIVE' WHERE id=m;
  UPDATE public.organisations SET status='SUSPENDED' WHERE id=a;
  BEGIN
    INSERT INTO public.organisation_admin_invitations(organisation_id,inviter_membership_id,email,token_hash,expires_at)
      VALUES (a,m,'suspended@example.test',repeat('f',64),now()+interval '1 day');
    RAISE EXCEPTION 'Suspended organisation accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'Suspended organisation accepted' THEN RAISE; END IF;
  END;
END $$;
ROLLBACK;
