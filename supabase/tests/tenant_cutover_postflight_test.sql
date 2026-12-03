-- Read-only structural assertions for an independently verified disposable
-- final-cutover database. These complement authenticated isolation tests; they
-- do not establish that every policy expression is safe or history is owned.
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE
  item text[];
  table_name text;
  function_signature text;
  function_id regprocedure;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['issues','categories','campus_locations','assignments','issue_updates',
    'notifications','issue_groups','issue_group_members','ticket_counters','organisation_ticket_counters'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_attribute a WHERE a.attrelid=to_regclass('public.'||table_name)
        AND a.attname='organisation_id' AND a.attnotnull AND NOT a.attisdropped
    ) THEN RAISE EXCEPTION 'Missing mandatory tenant ownership on %',table_name; END IF;
  END LOOP;

  FOREACH table_name IN ARRAY ARRAY['organisations','organisation_memberships','organisation_settings',
    'platform_owners','organisation_applications','organisation_admin_invitations','issues','categories',
    'campus_locations','assignments','issue_updates','notifications','issue_groups','issue_group_members',
    'ticket_counters','organisation_ticket_counters','organisation_membership_audit','organisation_settings_audit'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.oid=to_regclass('public.'||table_name) AND c.relrowsecurity) THEN
      RAISE EXCEPTION 'Missing RLS on %',table_name;
    END IF;
  END LOOP;

  FOREACH item SLICE 1 IN ARRAY ARRAY[
    ARRAY['issues','issues_organisation_reporter_fkey'],ARRAY['issues','issues_organisation_category_fkey'],
    ARRAY['issues','issues_organisation_ai_category_fkey'],ARRAY['assignments','assignments_organisation_issue_fkey'],
    ARRAY['issue_updates','updates_organisation_issue_fkey'],ARRAY['issue_groups','groups_organisation_primary_issue_fkey'],
    ARRAY['issue_group_members','group_members_organisation_issue_fkey'],ARRAY['issue_group_members','group_members_organisation_group_fkey'],
    ARRAY['notifications','notifications_organisation_issue_fkey'],ARRAY['notifications','notifications_organisation_recipient_fkey']
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid=to_regclass('public.'||item[1])
      AND c.conname=item[2] AND c.contype='f' AND c.convalidated) THEN
      RAISE EXCEPTION 'Missing or unvalidated tenant FK %.%',item[1],item[2];
    END IF;
  END LOOP;

  FOREACH table_name IN ARRAY ARRAY['assignments','issue_updates','issue_groups','issue_group_members','notifications'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid=to_regclass('public.'||table_name)
      AND t.tgname='tr_stamp_issue_child_organisation' AND t.tgenabled IN ('O','A')) THEN
      RAISE EXCEPTION 'Missing active tenant stamping trigger on %',table_name;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid='public.issues'::regclass
    AND t.tgname='tr_enforce_tenant_issue_submission' AND t.tgenabled IN ('O','A')) THEN
    RAISE EXCEPTION 'Missing active tenant issue submission guard';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
    AND tablename IN ('issues','assignments','issue_updates','issue_groups','issue_group_members','notifications','categories','campus_locations')
    AND (coalesce(qual,'') ILIKE '%is_admin(%' OR coalesce(with_check,'') ILIKE '%is_admin(%')) THEN
    RAISE EXCEPTION 'Legacy global administrator policy remains on a tenant operational table';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
    AND policyname IN ('issue_objects_tenant_read_guard','issue_objects_tenant_insert_guard','issue_objects_tenant_delete_guard')
    AND permissive='RESTRICTIVE') <> 3 THEN RAISE EXCEPTION 'Missing restrictive tenant storage policy'; END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='issue-attachments' AND public IS FALSE) THEN
    RAISE EXCEPTION 'Private issue attachment bucket missing';
  END IF;
  IF has_column_privilege('authenticated','public.profiles','student_id_number','SELECT')
    OR has_column_privilege('authenticated','public.profiles','department','SELECT') THEN
    RAISE EXCEPTION 'Legacy global student metadata remains selectable';
  END IF;

  FOREACH function_signature IN ARRAY ARRAY[
    'public.authorize_tenant_ai_request(uuid,uuid,uuid)',
    'public.read_tenant_ai_candidates(uuid,uuid,uuid)',
    'public.write_tenant_ai_result(uuid,uuid,uuid,text,jsonb)',
    'public.write_tenant_ai_duplicate(uuid,uuid,uuid,uuid,text,numeric)',
    'public.bootstrap_platform_owner(uuid)',
    'public.replace_issue_attachment_references(uuid,uuid,text[],text[],text[],text[])'
  ] LOOP
    function_id:=to_regprocedure(function_signature);
    IF function_id IS NULL OR has_function_privilege('anon',function_id,'EXECUTE')
      OR has_function_privilege('authenticated',function_id,'EXECUTE')
      OR NOT has_function_privilege('service_role',function_id,'EXECUTE') THEN
      RAISE EXCEPTION 'Missing or unsafe privileged function grant: %',function_signature;
    END IF;
  END LOOP;
  function_id:=to_regprocedure('public.emit_optional_issue_notification(uuid,uuid,text,text,public.notification_type,text)');
  IF function_id IS NULL OR has_function_privilege('anon',function_id,'EXECUTE')
    OR has_function_privilege('authenticated',function_id,'EXECUTE') OR has_function_privilege('service_role',function_id,'EXECUTE') THEN
    RAISE EXCEPTION 'Unsafe direct optional-notification execution grant';
  END IF;
  IF to_regprocedure('public.get_organisation_contact(uuid)') IS NULL
    OR to_regprocedure('public.get_organisation_admin_settings_v3(uuid)') IS NULL
    OR to_regprocedure('public.update_organisation_admin_settings_v3(uuid,text,text,boolean,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Migration 20 settings functions missing';
  END IF;
  IF to_regclass('public.admin_invitations') IS NOT NULL AND (
    has_table_privilege('authenticated','public.admin_invitations','SELECT')
    OR has_table_privilege('service_role','public.admin_invitations','SELECT')) THEN
    RAISE EXCEPTION 'Legacy global invitation table remains selectable';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns cols WHERE cols.table_schema='public'
    AND cols.table_name='issues' AND cols.column_name='ai_status' AND cols.column_default ILIKE '%UNAVAILABLE%') THEN
    RAISE EXCEPTION 'Migration 19 AI fallback default missing';
  END IF;
  RAISE NOTICE 'PASS: read-only tenant cutover structural checks';
END $$;
COMMIT;
