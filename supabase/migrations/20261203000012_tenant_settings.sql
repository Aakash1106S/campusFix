BEGIN;
CREATE TABLE public.organisation_settings_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL,
  old_settings jsonb NOT NULL,
  new_settings jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (organisation_id,actor_id) REFERENCES public.organisation_memberships(organisation_id,user_id)
);
CREATE INDEX organisation_settings_audit_org_time_idx ON public.organisation_settings_audit(organisation_id,created_at DESC);
ALTER TABLE public.organisation_settings_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organisation_settings_audit FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.organisation_settings_audit TO authenticated;
CREATE POLICY organisation_settings_audit_admin_read ON public.organisation_settings_audit FOR SELECT TO authenticated
USING (public.is_organisation_admin(organisation_id));

CREATE FUNCTION public.get_organisation_admin_settings(p_organisation_id uuid)
RETURNS TABLE(name text,ticket_prefix text,ai_enabled boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT o.name,coalesce(nullif(s.ticket_numbering->>'prefix',''),'CF'),s.ai_enabled
    FROM public.organisations o JOIN public.organisation_settings s ON s.organisation_id=o.id WHERE o.id=p_organisation_id;
END $$;

CREATE FUNCTION public.update_organisation_admin_settings(p_organisation_id uuid,p_name text,p_ticket_prefix text,p_ai_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_old jsonb; v_new jsonb;
BEGIN
  PERFORM 1 FROM public.organisations WHERE id=p_organisation_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND OR NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  IF p_name IS NULL OR length(trim(p_name)) NOT BETWEEN 2 AND 200 OR p_ticket_prefix IS NULL OR p_ticket_prefix !~ '^[A-Z0-9]{2,12}$' OR p_ai_enabled IS NULL THEN
    RAISE EXCEPTION 'Invalid organisation settings' USING ERRCODE='check_violation';
  END IF;
  SELECT jsonb_build_object('name',o.name,'ticket_prefix',coalesce(nullif(s.ticket_numbering->>'prefix',''),'CF'),'ai_enabled',s.ai_enabled)
    INTO v_old FROM public.organisations o JOIN public.organisation_settings s ON s.organisation_id=o.id WHERE o.id=p_organisation_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Organisation settings unavailable' USING ERRCODE='no_data_found'; END IF;
  UPDATE public.organisations SET name=trim(p_name),updated_at=clock_timestamp() WHERE id=p_organisation_id;
  UPDATE public.organisation_settings SET ticket_numbering=jsonb_set(ticket_numbering,'{prefix}',to_jsonb(p_ticket_prefix)),ai_enabled=p_ai_enabled,updated_at=clock_timestamp() WHERE organisation_id=p_organisation_id;
  v_new:=jsonb_build_object('name',trim(p_name),'ticket_prefix',p_ticket_prefix,'ai_enabled',p_ai_enabled);
  IF v_old IS DISTINCT FROM v_new THEN
    INSERT INTO public.organisation_settings_audit(organisation_id,actor_id,old_settings,new_settings) VALUES(p_organisation_id,auth.uid(),v_old,v_new);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.get_organisation_admin_settings(uuid),public.update_organisation_admin_settings(uuid,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_organisation_admin_settings(uuid),public.update_organisation_admin_settings(uuid,text,text,boolean) TO authenticated;
COMMIT;
