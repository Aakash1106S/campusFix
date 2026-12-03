-- New tenant-prefixed private paths, with protected read access to legacy paths.
BEGIN;
CREATE FUNCTION public.can_access_issue_object(p_name text,p_action text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE parts text[] := string_to_array(p_name,'/'); v_issue public.issues; v_issue_id text; v_org_id text; v_file text;
BEGIN
  IF p_action NOT IN ('read','upload','delete') OR p_name IS NULL OR position('..' IN p_name)>0 THEN RETURN false; END IF;
  IF array_length(parts,1)=5 AND parts[1]='organisations' AND parts[3]='issues' THEN
    v_org_id:=parts[2]; v_issue_id:=parts[4]; v_file:=parts[5];
  ELSIF array_length(parts,1)=3 AND parts[1]='issues' AND p_action='read' THEN
    -- Existing files remain readable while their copy migration is reviewed.
    v_issue_id:=parts[2]; v_file:=parts[3];
  ELSE RETURN false; END IF;
  IF v_file !~ '^[A-Za-z0-9._-]{1,200}$' THEN RETURN false; END IF;
  SELECT * INTO v_issue FROM public.issues WHERE id::text=v_issue_id;
  IF NOT FOUND OR (v_org_id IS NOT NULL AND v_org_id IS DISTINCT FROM v_issue.organisation_id::text)
    OR NOT public.has_active_organisation_membership(v_issue.organisation_id) THEN RETURN false; END IF;
  IF p_action='delete' THEN RETURN public.is_organisation_admin(v_issue.organisation_id); END IF;
  IF public.is_organisation_admin(v_issue.organisation_id) THEN RETURN true; END IF;
  RETURN v_issue.reporter_id=auth.uid() AND (p_action='read' OR v_issue.status='REPORTED');
END $$;
REVOKE ALL ON FUNCTION public.can_access_issue_object(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_issue_object(text,text) TO authenticated;

ALTER POLICY issue_attachments_select ON storage.objects TO authenticated
USING (bucket_id='issue-attachments' AND public.can_access_issue_object(name,'read'));
ALTER POLICY issue_attachments_insert ON storage.objects TO authenticated
WITH CHECK (bucket_id='issue-attachments' AND public.can_access_issue_object(name,'upload'));
ALTER POLICY issue_attachments_delete ON storage.objects TO authenticated
USING (bucket_id='issue-attachments' AND public.can_access_issue_object(name,'delete'));
DROP POLICY issue_objects_tenant_read_guard ON storage.objects;
DROP POLICY issue_objects_tenant_insert_guard ON storage.objects;
DROP POLICY issue_objects_tenant_delete_guard ON storage.objects;
DROP POLICY issue_objects_tenant_admin_read ON storage.objects;
DROP POLICY issue_objects_tenant_admin_insert ON storage.objects;
CREATE POLICY issue_objects_tenant_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
USING (bucket_id<>'issue-attachments' OR public.can_access_issue_object(name,'read'));
CREATE POLICY issue_objects_tenant_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (bucket_id<>'issue-attachments' OR public.can_access_issue_object(name,'upload'));
CREATE POLICY issue_objects_tenant_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
USING (bucket_id<>'issue-attachments' OR public.can_access_issue_object(name,'delete'));

CREATE OR REPLACE FUNCTION public.assert_issue_attachment_paths(p_issue_id uuid,p_paths text[],p_maximum integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,storage AS $$
DECLARE v_path text; v_org uuid; v_legacy text; v_tenant text; v_file text;
BEGIN
  SELECT organisation_id INTO v_org FROM public.issues WHERE id=p_issue_id;
  IF v_org IS NULL THEN RAISE EXCEPTION 'Issue organisation missing' USING ERRCODE='foreign_key_violation'; END IF;
  IF coalesce(array_length(p_paths,1),0)>p_maximum THEN RAISE EXCEPTION 'Attachment limit exceeded' USING ERRCODE='check_violation'; END IF;
  v_legacy:='issues/' || p_issue_id::text || '/';
  v_tenant:='organisations/' || v_org::text || '/issues/' || p_issue_id::text || '/';
  FOREACH v_path IN ARRAY coalesce(p_paths,'{}'::text[]) LOOP
    IF left(v_path,length(v_tenant))=v_tenant THEN v_file:=substr(v_path,length(v_tenant)+1);
    ELSIF left(v_path,length(v_legacy))=v_legacy THEN v_file:=substr(v_path,length(v_legacy)+1);
    ELSE RAISE EXCEPTION 'Attachment does not belong to issue' USING ERRCODE='check_violation'; END IF;
    IF v_file !~ '^[A-Za-z0-9._-]{1,200}$' OR position('..' IN v_file)>0 THEN
      RAISE EXCEPTION 'Invalid attachment path' USING ERRCODE='check_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='issue-attachments' AND name=v_path) THEN
      RAISE EXCEPTION 'Attachment object does not exist' USING ERRCODE='foreign_key_violation';
    END IF;
  END LOOP;
END $$;

-- Compare-and-swap prevents a copy job from overwriting concurrent references.
CREATE FUNCTION public.replace_issue_attachment_references(
  p_issue_id uuid,p_organisation_id uuid,p_old_photos text[],p_old_resolution text[],
  p_new_photos text[],p_new_resolution text[]
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN RAISE EXCEPTION 'Trusted service required' USING ERRCODE='insufficient_privilege'; END IF;
  UPDATE public.issues SET photo_urls=p_new_photos,resolution_photo_urls=p_new_resolution
  WHERE id=p_issue_id AND organisation_id=p_organisation_id
    AND photo_urls=p_old_photos AND resolution_photo_urls=p_old_resolution;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.replace_issue_attachment_references(uuid,uuid,text[],text[],text[],text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.replace_issue_attachment_references(uuid,uuid,text[],text[],text[],text[]) TO service_role;
COMMIT;
