-- LOCAL DISPOSABLE DATABASE ONLY. Read/constraint checks roll back their fixtures.
BEGIN;
DO $$
DECLARE k constant uuid := 'cf000000-0000-4000-8000-000000000001';
  other_org uuid := gen_random_uuid(); other_issue uuid := gen_random_uuid();
  blocked boolean := false;
BEGIN
  IF (SELECT count(*) FROM public.organisations WHERE id=k AND slug='kalvium') <> 1 THEN RAISE EXCEPTION 'Kalvium missing'; END IF;
  IF (SELECT count(*) FROM public.platform_owners) <> 0 THEN RAISE EXCEPTION 'Unexpected platform owner'; END IF;
  IF (SELECT count(*) FROM public.organisation_memberships WHERE organisation_id=k AND user_id::text LIKE '30000000-%') <> 5 THEN RAISE EXCEPTION 'Membership count mismatch'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organisation_memberships WHERE organisation_id=k AND user_id='30000000-0000-4000-8000-000000000002' AND role='ORG_ADMIN' AND status='ACTIVE') THEN RAISE EXCEPTION 'Admin mapping incorrect'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organisation_memberships WHERE organisation_id=k AND user_id='30000000-0000-4000-8000-000000000001' AND role='STUDENT' AND status='ACTIVE' AND student_id_number='KLV-001' AND department='Science') THEN RAISE EXCEPTION 'Student mapping incorrect'; END IF;
  IF (SELECT count(*) FROM public.organisation_memberships WHERE organisation_id=k AND user_id IN ('30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000005') AND status='SUSPENDED') <> 2 THEN RAISE EXCEPTION 'Inactive or banned user became active'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organisation_memberships WHERE user_id='30000000-0000-4000-8000-000000000004' AND status='PENDING') THEN RAISE EXCEPTION 'Unverified user became active'; END IF;
  IF (SELECT count(*) FROM public.issues WHERE id IN ('30000000-0000-4000-8000-000000000101','30000000-0000-4000-8000-000000000102') AND organisation_id=k AND ticket_number LIKE 'CF-%') <> 2 THEN RAISE EXCEPTION 'Issue identity or tenant mismatch'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.issues WHERE id='30000000-0000-4000-8000-000000000101' AND ticket_number='CF-' || extract(year from created_at AT TIME ZONE 'UTC')::integer::text || '-0001')
    OR NOT EXISTS (SELECT 1 FROM public.issues WHERE id='30000000-0000-4000-8000-000000000102' AND ticket_number='CF-' || extract(year from created_at AT TIME ZONE 'UTC')::integer::text || '-0002') THEN
    RAISE EXCEPTION 'Fixture ticket numbers changed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.issues WHERE id='30000000-0000-4000-8000-000000000101' AND photo_urls=ARRAY['issues/30000000-0000-4000-8000-000000000101/fixture.jpg']) THEN RAISE EXCEPTION 'Attachment path changed'; END IF;
  IF (SELECT count(*) FROM public.assignments WHERE organisation_id=k) <> 1 OR (SELECT count(*) FROM public.issue_updates WHERE organisation_id=k) <> 2 OR (SELECT count(*) FROM public.notifications WHERE organisation_id=k) <> 1 OR (SELECT count(*) FROM public.issue_groups WHERE organisation_id=k) <> 1 OR (SELECT count(*) FROM public.issue_group_members WHERE organisation_id=k) <> 1 THEN RAISE EXCEPTION 'Operational record ownership mismatch'; END IF;
  INSERT INTO public.organisations(id,name,slug,organisation_type) VALUES (other_org,'Other test','other-' || other_org,'educational');
  BEGIN
    INSERT INTO public.issue_group_members(organisation_id,group_id,issue_id) VALUES (other_org,'30000000-0000-4000-8000-000000000201','30000000-0000-4000-8000-000000000101');
  EXCEPTION WHEN foreign_key_violation THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Cross-organisation group membership accepted'; END IF;
  blocked := false;
  BEGIN
    INSERT INTO public.issues(id,organisation_id,reporter_id,title,description,category,building,floor,room_or_area)
      VALUES (other_issue,other_org,'30000000-0000-4000-8000-000000000001','Cross tenant issue','A cross organisation fixture description.','ELECTRICAL','Building','1','Room');
  EXCEPTION WHEN foreign_key_violation THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Cross-organisation issue references accepted'; END IF;
  DELETE FROM public.organisations WHERE id=other_org;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000002',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
DO $$
DECLARE blocked boolean := false;
BEGIN
  INSERT INTO public.categories(code,name,created_by) VALUES ('PHASE3_TEST','Phase 3 Test','30000000-0000-4000-8000-000000000002');
  UPDATE public.issues SET category='PHASE3_TEST' WHERE id='30000000-0000-4000-8000-000000000101';
  IF NOT EXISTS (SELECT 1 FROM public.issues WHERE id='30000000-0000-4000-8000-000000000101' AND category='PHASE3_TEST') THEN
    RAISE EXCEPTION 'Legacy category and issue writes are incompatible';
  END IF;
  BEGIN
    UPDATE public.issues SET organisation_id=NULL WHERE id='30000000-0000-4000-8000-000000000101';
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Administrator could reassign issue ownership'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
