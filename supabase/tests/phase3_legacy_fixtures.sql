-- LOCAL DISPOSABLE DATABASE ONLY. The caller must verify the target before running.
BEGIN;
INSERT INTO auth.users (id,email,email_confirmed_at,raw_user_meta_data,banned_until) VALUES
  ('30000000-0000-4000-8000-000000000001','phase3-student@example.test',now(),'{"full_name":"Student","student_id_number":"KLV-001","department":"Science"}',NULL),
  ('30000000-0000-4000-8000-000000000002','phase3-admin@example.test',now(),'{"full_name":"Administrator"}',NULL),
  ('30000000-0000-4000-8000-000000000003','phase3-inactive@example.test',now(),'{"full_name":"Inactive"}',NULL),
  ('30000000-0000-4000-8000-000000000004','phase3-unverified@example.test',NULL,'{"full_name":"Unverified"}',NULL),
  ('30000000-0000-4000-8000-000000000005','phase3-banned@example.test',now(),'{"full_name":"Banned"}',now() + interval '1 day');
UPDATE public.profiles SET role='ADMIN' WHERE id='30000000-0000-4000-8000-000000000002';
UPDATE public.profiles SET is_active=false WHERE id='30000000-0000-4000-8000-000000000003';
INSERT INTO public.issues(id,reporter_id,title,description,category,building,floor,room_or_area)
VALUES
 ('30000000-0000-4000-8000-000000000101','30000000-0000-4000-8000-000000000001','Broken classroom light','A classroom light is not working.','ELECTRICAL','Fixture Building','1','Room 101'),
 ('30000000-0000-4000-8000-000000000102','30000000-0000-4000-8000-000000000001','Leaking classroom pipe','A pipe is leaking in the classroom.','PLUMBING','Fixture Building','1','Room 102');
INSERT INTO storage.objects(bucket_id,name) VALUES ('issue-attachments','issues/30000000-0000-4000-8000-000000000101/fixture.jpg');
UPDATE public.issues SET photo_urls=ARRAY['issues/30000000-0000-4000-8000-000000000101/fixture.jpg'] WHERE id='30000000-0000-4000-8000-000000000101';
INSERT INTO public.assignments(issue_id,department,assigned_by) VALUES ('30000000-0000-4000-8000-000000000101','Facilities','30000000-0000-4000-8000-000000000002');
INSERT INTO public.notifications(user_id,issue_id,title,message) VALUES ('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000101','Fixture','Fixture notification');
INSERT INTO public.issue_groups(id,primary_issue_id,group_title) VALUES ('30000000-0000-4000-8000-000000000201','30000000-0000-4000-8000-000000000101','Fixture group');
INSERT INTO public.issue_group_members(group_id,issue_id) VALUES ('30000000-0000-4000-8000-000000000201','30000000-0000-4000-8000-000000000102');
INSERT INTO public.retained_issue_archives(original_issue_id,reporter_id,issue_snapshot,deletion_context) VALUES ('30000000-0000-4000-8000-000000000999','30000000-0000-4000-8000-000000000001','{}','SYSTEM_SERVICE');
COMMIT;
