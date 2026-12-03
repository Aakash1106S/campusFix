-- Coordinated local cutover for tenant-aware issue creation. Do not deploy alone.
BEGIN;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.issues WHERE organisation_id IS NULL)
     OR EXISTS (SELECT 1 FROM public.categories WHERE organisation_id IS NULL) THEN
    RAISE EXCEPTION 'Resolve unowned issues and categories before tenant issue cutover';
  END IF;
END $$;
ALTER TABLE public.issues ALTER COLUMN organisation_id SET NOT NULL;
ALTER TABLE public.categories ALTER COLUMN organisation_id SET NOT NULL;

-- Composite references from the Phase 3 migration replace the global code FK.
ALTER TABLE public.issues DROP CONSTRAINT IF EXISTS issues_category_fkey;
ALTER TABLE public.issues DROP CONSTRAINT IF EXISTS issues_ai_suggested_category_fkey;
ALTER TABLE public.categories DROP CONSTRAINT IF EXISTS categories_code_key;
ALTER TABLE public.issues DROP CONSTRAINT IF EXISTS issues_ticket_number_key;
ALTER TABLE public.campus_locations DROP CONSTRAINT IF EXISTS uq_campus_location;

CREATE OR REPLACE FUNCTION public.protect_transition_organisation_id() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    IF TG_OP = 'INSERT' AND NEW.organisation_id IS NOT NULL THEN
      IF TG_TABLE_NAME = 'issues' THEN
        IF NEW.reporter_id IS DISTINCT FROM auth.uid() OR NOT public.has_active_organisation_membership(NEW.organisation_id) THEN
          RAISE EXCEPTION 'Tenant ownership is not client assignable' USING ERRCODE = 'insufficient_privilege';
        END IF;
      ELSIF TG_TABLE_NAME IN ('categories', 'campus_locations') THEN
        IF NOT public.is_organisation_admin(NEW.organisation_id) THEN
          RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE = 'insufficient_privilege';
        END IF;
      ELSE
        RAISE EXCEPTION 'Tenant ownership is not client assignable' USING ERRCODE = 'insufficient_privilege';
      END IF;
    ELSIF TG_OP = 'UPDATE' AND NEW.organisation_id IS DISTINCT FROM OLD.organisation_id THEN
      RAISE EXCEPTION 'Tenant ownership is immutable for browser sessions' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.organisation_id IS NULL AND TG_TABLE_NAME IN ('categories','campus_locations') THEN
    IF (SELECT count(*) FROM public.organisations) <> 1 OR NOT EXISTS (
      SELECT 1 FROM public.organisations WHERE id='cf000000-0000-4000-8000-000000000001' AND slug='kalvium'
    ) THEN RAISE EXCEPTION 'Legacy catalog compatibility requires a single Kalvium organisation'; END IF;
    NEW.organisation_id := 'cf000000-0000-4000-8000-000000000001';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.generate_ticket_number() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth AS $$
DECLARE v_year integer := extract(year FROM now() AT TIME ZONE 'UTC')::integer;
  v_sequence bigint; v_prefix text;
BEGIN
  IF NEW.organisation_id IS NULL OR (
    NOT public.is_trusted_service_context() AND
    (NEW.reporter_id IS DISTINCT FROM auth.uid() OR NOT public.has_active_organisation_membership(NEW.organisation_id))
  ) THEN RAISE EXCEPTION 'Active organisation membership required' USING ERRCODE='insufficient_privilege'; END IF;
  SELECT coalesce(nullif(s.ticket_numbering->>'prefix',''),'CF') INTO v_prefix
  FROM public.organisations o JOIN public.organisation_settings s ON s.organisation_id=o.id
  WHERE o.id=NEW.organisation_id AND o.status='ACTIVE';
  IF NOT FOUND OR v_prefix !~ '^[A-Z0-9]{2,12}$' THEN
    RAISE EXCEPTION 'Organisation unavailable or ticket prefix invalid' USING ERRCODE='check_violation';
  END IF;
  INSERT INTO public.organisation_ticket_counters(organisation_id,year,current_val)
  VALUES (NEW.organisation_id,v_year,1)
  ON CONFLICT (organisation_id,year) DO UPDATE SET current_val=public.organisation_ticket_counters.current_val+1
  RETURNING current_val INTO v_sequence;
  NEW.ticket_number := v_prefix || '-' || v_year::text || '-' ||
    CASE WHEN length(v_sequence::text)<4 THEN lpad(v_sequence::text,4,'0') ELSE v_sequence::text END;
  RETURN NEW;
END $$;

-- Enforce initial state even for a globally privileged legacy profile.
CREATE FUNCTION public.enforce_tenant_issue_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    IF NEW.reporter_id IS DISTINCT FROM auth.uid() OR NOT public.has_active_organisation_membership(NEW.organisation_id)
       OR NEW.status IS DISTINCT FROM 'REPORTED' OR NEW.assigned_department IS NOT NULL
       OR NEW.assigned_to_name IS NOT NULL OR NEW.resolution_notes IS NOT NULL
       OR coalesce(array_length(NEW.resolution_photo_urls,1),0)>0 OR NEW.resolved_at IS NOT NULL
       OR NEW.reopened_at IS NOT NULL OR NEW.reopened_reason IS NOT NULL
       OR NEW.ai_suggested_category IS NOT NULL OR NEW.ai_suggested_priority IS NOT NULL
       OR NEW.ai_summary IS NOT NULL OR NEW.ai_suggested_department IS NOT NULL
       OR NEW.ai_status IS DISTINCT FROM 'PENDING' OR coalesce(array_length(NEW.photo_urls,1),0)>0 THEN
      RAISE EXCEPTION 'Invalid tenant issue submission' USING ERRCODE='insufficient_privilege';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.organisation_id=NEW.organisation_id AND c.code=NEW.category AND c.is_active) THEN
      RAISE EXCEPTION 'Invalid tenant category' USING ERRCODE='foreign_key_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_tenant_issue_submission() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tr_enforce_tenant_issue_submission BEFORE INSERT ON public.issues
FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_issue_submission();

-- Restrictive policies intersect with existing grants and cannot be bypassed by
-- the old permissive global-admin policies. The full cutover must replace them.
CREATE POLICY issues_tenant_select_guard ON public.issues AS RESTRICTIVE FOR SELECT TO authenticated
USING (public.has_active_organisation_membership(organisation_id) AND (reporter_id=auth.uid() OR public.is_organisation_admin(organisation_id)));
CREATE POLICY issues_tenant_insert_guard ON public.issues AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (reporter_id=auth.uid() AND public.has_active_organisation_membership(organisation_id));
CREATE POLICY issues_tenant_update_guard ON public.issues AS RESTRICTIVE FOR UPDATE TO authenticated
USING (public.has_active_organisation_membership(organisation_id) AND (public.is_organisation_admin(organisation_id) OR (reporter_id=auth.uid() AND NOT public.is_admin())))
WITH CHECK (public.has_active_organisation_membership(organisation_id) AND (public.is_organisation_admin(organisation_id) OR (reporter_id=auth.uid() AND NOT public.is_admin())));
CREATE POLICY categories_tenant_select_guard ON public.categories AS RESTRICTIVE FOR SELECT TO authenticated
USING (public.has_active_organisation_membership(organisation_id));
CREATE POLICY categories_tenant_admin_access ON public.categories FOR ALL TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));
CREATE POLICY categories_tenant_insert_guard ON public.categories AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (public.is_organisation_admin(organisation_id));
CREATE POLICY categories_tenant_update_guard ON public.categories AS RESTRICTIVE FOR UPDATE TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));
CREATE POLICY categories_tenant_delete_guard ON public.categories AS RESTRICTIVE FOR DELETE TO authenticated
USING (public.is_organisation_admin(organisation_id));
CREATE POLICY locations_tenant_select_guard ON public.campus_locations AS RESTRICTIVE FOR SELECT TO authenticated
USING (public.has_active_organisation_membership(organisation_id));
CREATE POLICY locations_tenant_admin_access ON public.campus_locations FOR ALL TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));
CREATE POLICY locations_tenant_insert_guard ON public.campus_locations AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (public.is_organisation_admin(organisation_id));
CREATE POLICY locations_tenant_update_guard ON public.campus_locations AS RESTRICTIVE FOR UPDATE TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));
CREATE POLICY locations_tenant_delete_guard ON public.campus_locations AS RESTRICTIVE FOR DELETE TO authenticated
USING (public.is_organisation_admin(organisation_id));

-- Child rows can contain complaint content even when the parent issue is hidden.
CREATE POLICY updates_tenant_read_guard ON public.issue_updates AS RESTRICTIVE FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.issues i WHERE i.id=issue_updates.issue_id
  AND public.has_active_organisation_membership(i.organisation_id)
  AND (public.is_organisation_admin(i.organisation_id) OR (i.reporter_id=auth.uid() AND issue_updates.is_internal IS FALSE))));
CREATE POLICY assignments_tenant_read_guard ON public.assignments AS RESTRICTIVE FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.issues i WHERE i.id=assignments.issue_id
  AND public.has_active_organisation_membership(i.organisation_id)
  AND (public.is_organisation_admin(i.organisation_id) OR i.reporter_id=auth.uid())));
CREATE POLICY groups_tenant_guard ON public.issue_groups AS RESTRICTIVE FOR ALL TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));
CREATE POLICY group_members_tenant_guard ON public.issue_group_members AS RESTRICTIVE FOR ALL TO authenticated
USING (public.is_organisation_admin(organisation_id)) WITH CHECK (public.is_organisation_admin(organisation_id));

-- Existing photo paths are retained; tenant checks apply independently in Storage.
CREATE POLICY issue_objects_tenant_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
USING (bucket_id <> 'issue-attachments' OR EXISTS (
  SELECT 1 FROM public.issues i WHERE i.id::text=(storage.foldername(name))[2]
    AND public.has_active_organisation_membership(i.organisation_id)
    AND (i.reporter_id=auth.uid() OR public.is_organisation_admin(i.organisation_id))));
CREATE POLICY issue_objects_tenant_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (bucket_id <> 'issue-attachments' OR EXISTS (
  SELECT 1 FROM public.issues i WHERE i.id::text=(storage.foldername(name))[2]
    AND public.has_active_organisation_membership(i.organisation_id)
    AND ((i.reporter_id=auth.uid() AND i.status='REPORTED') OR public.is_organisation_admin(i.organisation_id))));
CREATE POLICY issue_objects_tenant_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
USING (bucket_id <> 'issue-attachments' OR EXISTS (
  SELECT 1 FROM public.issues i WHERE i.id::text=(storage.foldername(name))[2]
    AND public.is_organisation_admin(i.organisation_id)));
COMMIT;
