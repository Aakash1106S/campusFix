-- Run only against an isolated test database; all fixtures are rolled back.
BEGIN;
DO $$
DECLARE
  reporter uuid := gen_random_uuid(); issue uuid; blocked boolean := false;
BEGIN
  INSERT INTO auth.users (id,email,email_confirmed_at,raw_user_meta_data)
  VALUES (reporter, 'guard-' || reporter || '@example.test', now(), '{}'::jsonb);
  INSERT INTO public.issues(reporter_id,title,description,category,building,floor,room_or_area)
  VALUES (reporter,'Guard test issue','An isolated issue identity guard test.','ELECTRICAL','Test building','1','Room 1')
  RETURNING id INTO issue;
  BEGIN
    UPDATE public.issues SET title = 'Altered issue title' WHERE id = issue;
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Identity guard did not block protected field mutation'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.issues WHERE id = issue AND title = 'Guard test issue') THEN
    RAISE EXCEPTION 'Original issue title was not preserved';
  END IF;
END $$;
ROLLBACK;
