BEGIN;
CREATE TABLE public.platform_security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid REFERENCES public.organisations(id) ON DELETE RESTRICT,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  event text NOT NULL CHECK(event IN ('OWNER_BOOTSTRAPPED','ORGANISATION_ACTIVATED','ORGANISATION_SUSPENDED','ORGANISATION_RESTORED','APPLICATION_APPROVED','APPLICATION_REJECTED')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_security_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_security_events FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.platform_security_events TO authenticated;
CREATE POLICY platform_security_events_owner_read ON public.platform_security_events FOR SELECT TO authenticated USING (public.is_platform_owner());
CREATE FUNCTION public.record_organisation_application_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF OLD.status='PENDING' AND NEW.status IN ('APPROVED','REJECTED') THEN
    INSERT INTO public.platform_security_events(organisation_id,actor_id,event,reason)
    VALUES(NEW.organisation_id,NEW.reviewed_by,CASE WHEN NEW.status='APPROVED' THEN 'APPLICATION_APPROVED' ELSE 'APPLICATION_REJECTED' END,NEW.rejection_reason);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.record_organisation_application_review() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tr_record_organisation_application_review AFTER UPDATE OF status ON public.organisation_applications
FOR EACH ROW EXECUTE FUNCTION public.record_organisation_application_review();

CREATE FUNCTION public.bootstrap_platform_owner(p_user_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() THEN RAISE EXCEPTION 'Trusted service required' USING ERRCODE='insufficient_privilege'; END IF;
  LOCK TABLE public.platform_owners IN ACCESS EXCLUSIVE MODE;
  IF EXISTS(SELECT 1 FROM public.platform_owners) THEN RETURN false; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=p_user_id AND p.is_active
    AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())) THEN
    RAISE EXCEPTION 'Eligible verified account required' USING ERRCODE='check_violation';
  END IF;
  INSERT INTO public.platform_owners(user_id) VALUES(p_user_id);
  INSERT INTO public.platform_security_events(target_user_id,event) VALUES(p_user_id,'OWNER_BOOTSTRAPPED');
  RETURN true;
END $$;

CREATE FUNCTION public.owner_list_organisations()
RETURNS TABLE(id uuid,name text,slug text,status text,created_at timestamptz,membership_count bigint,issue_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_platform_owner() THEN RAISE EXCEPTION 'Platform owner required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT o.id,o.name,o.slug,o.status,o.created_at,
    (SELECT count(*) FROM public.organisation_memberships m WHERE m.organisation_id=o.id),
    (SELECT count(*) FROM public.issues i WHERE i.organisation_id=o.id)
    FROM public.organisations o ORDER BY o.created_at DESC LIMIT 200;
END $$;

CREATE FUNCTION public.owner_set_organisation_status(p_organisation_id uuid,p_status text,p_reason text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_org public.organisations;
BEGIN
  IF NOT public.is_platform_owner() THEN RAISE EXCEPTION 'Platform owner required' USING ERRCODE='insufficient_privilege'; END IF;
  IF p_status NOT IN ('ACTIVE','SUSPENDED') OR length(trim(coalesce(p_reason,'')))<5 OR length(p_reason)>1000 THEN RAISE EXCEPTION 'Valid status and reason required' USING ERRCODE='check_violation'; END IF;
  SELECT * INTO v_org FROM public.organisations WHERE id=p_organisation_id FOR UPDATE;
  IF NOT FOUND OR NOT ((v_org.status='ACTIVE' AND p_status='SUSPENDED') OR (v_org.status='SUSPENDED' AND p_status='ACTIVE' AND v_org.approved_at IS NOT NULL) OR (v_org.status='PENDING' AND p_status='ACTIVE')) THEN
    RAISE EXCEPTION 'Invalid organisation transition' USING ERRCODE='check_violation';
  END IF;
  IF v_org.status='PENDING' AND (NOT EXISTS(SELECT 1 FROM public.organisation_settings s WHERE s.organisation_id=p_organisation_id)
    OR NOT EXISTS(SELECT 1 FROM public.organisation_memberships m JOIN public.profiles p ON p.id=m.user_id JOIN auth.users u ON u.id=p.id
      WHERE m.organisation_id=p_organisation_id AND m.role='ORG_ADMIN' AND m.status='ACTIVE' AND p.is_active
        AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()))) THEN
    RAISE EXCEPTION 'An eligible administrator and organisation settings are required' USING ERRCODE='check_violation';
  END IF;
  UPDATE public.organisations SET status=p_status,approved_at=CASE WHEN v_org.status='PENDING' AND p_status='ACTIVE' THEN clock_timestamp() ELSE approved_at END,
    approved_by=CASE WHEN v_org.status='PENDING' AND p_status='ACTIVE' THEN auth.uid() ELSE approved_by END,updated_at=clock_timestamp() WHERE id=p_organisation_id;
  INSERT INTO public.platform_security_events(organisation_id,actor_id,event,reason) VALUES(p_organisation_id,auth.uid(),CASE WHEN v_org.status='PENDING' THEN 'ORGANISATION_ACTIVATED' WHEN p_status='ACTIVE' THEN 'ORGANISATION_RESTORED' ELSE 'ORGANISATION_SUSPENDED' END,trim(p_reason));
  RETURN true;
END $$;
CREATE FUNCTION public.owner_dashboard_stats()
RETURNS TABLE(total_organisations bigint,active_organisations bigint,suspended_organisations bigint,pending_applications bigint,approved_applications bigint,rejected_applications bigint,total_memberships bigint,total_issues bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_platform_owner() THEN RAISE EXCEPTION 'Platform owner required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT (SELECT count(*) FROM public.organisations),(SELECT count(*) FROM public.organisations WHERE status='ACTIVE'),
    (SELECT count(*) FROM public.organisations WHERE status='SUSPENDED'),(SELECT count(*) FROM public.organisation_applications WHERE status='PENDING'),
    (SELECT count(*) FROM public.organisation_applications WHERE status='APPROVED'),(SELECT count(*) FROM public.organisation_applications WHERE status='REJECTED'),
    (SELECT count(*) FROM public.organisation_memberships),(SELECT count(*) FROM public.issues);
END $$;
CREATE FUNCTION public.owner_recent_security_events()
RETURNS TABLE(event text,reason text,created_at timestamptz,organisation_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_platform_owner() THEN RAISE EXCEPTION 'Platform owner required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT e.event,e.reason,e.created_at,e.organisation_id FROM public.platform_security_events e ORDER BY e.created_at DESC LIMIT 50;
END $$;
REVOKE ALL ON FUNCTION public.bootstrap_platform_owner(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bootstrap_platform_owner(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.owner_list_organisations(),public.owner_set_organisation_status(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.owner_list_organisations(),public.owner_set_organisation_status(uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.owner_dashboard_stats(),public.owner_recent_security_events() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_stats(),public.owner_recent_security_events() TO authenticated;
COMMIT;
