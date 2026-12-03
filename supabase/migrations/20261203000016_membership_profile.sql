BEGIN;
CREATE OR REPLACE FUNCTION public.protect_profile_security() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.is_trusted_service_context() AND (
    NEW.id IS DISTINCT FROM OLD.id OR NEW.email IS DISTINCT FROM OLD.email OR
    NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active OR
    NEW.student_id_number IS DISTINCT FROM OLD.student_id_number OR NEW.department IS DISTINCT FROM OLD.department OR
    NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN RAISE EXCEPTION 'Protected profile fields require trusted provisioning' USING ERRCODE='insufficient_privilege'; END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $$;
-- New global identities do not acquire organisation-specific student metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
DECLARE v_name text; v_phone text;
BEGIN
  v_name:=left(coalesce(nullif(trim(NEW.raw_user_meta_data->>'full_name'),''),split_part(coalesce(NEW.email,NEW.id::text || '@campusfix.local'),'@',1)),100);
  v_phone:=left(nullif(trim(NEW.raw_user_meta_data->>'phone_number'),''),20);
  INSERT INTO public.profiles(id,email,full_name,role,phone_number,is_active)
    VALUES(NEW.id,NEW.email,v_name,'STUDENT',v_phone,true)
  ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email,full_name=coalesce(nullif(trim(EXCLUDED.full_name),''),public.profiles.full_name),
    phone_number=coalesce(EXCLUDED.phone_number,public.profiles.phone_number),updated_at=clock_timestamp();
  RETURN NEW;
END $$;
CREATE FUNCTION public.get_own_organisation_profile(p_organisation_id uuid)
RETURNS TABLE(id uuid,email text,full_name text,role text,is_active boolean,phone_number text,student_id_number text,department text,avatar_url text,created_at timestamptz,updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  IF NOT public.has_active_organisation_membership(p_organisation_id) THEN RAISE EXCEPTION 'Active membership required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT p.id,p.email,p.full_name,CASE WHEN m.role='ORG_ADMIN' THEN 'ADMIN' ELSE 'STUDENT' END,p.is_active,p.phone_number,m.student_id_number,m.department,p.avatar_url,p.created_at,greatest(p.updated_at,m.updated_at)
    FROM public.profiles p JOIN public.organisation_memberships m ON m.user_id=p.id WHERE p.id=auth.uid() AND m.organisation_id=p_organisation_id;
END $$;
CREATE FUNCTION public.get_organisation_member_details(p_organisation_id uuid,p_user_id uuid)
RETURNS TABLE(student_id_number text,department text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT public.is_organisation_admin(p_organisation_id) THEN RAISE EXCEPTION 'Tenant administrator required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN QUERY SELECT m.student_id_number,m.department FROM public.organisation_memberships m WHERE m.organisation_id=p_organisation_id AND m.user_id=p_user_id;
END $$;
CREATE FUNCTION public.update_own_organisation_profile(p_organisation_id uuid,p_full_name text,p_phone_number text,p_student_id_number text,p_department text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
BEGIN
  PERFORM 1 FROM public.organisations WHERE id=p_organisation_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND OR NOT public.has_active_organisation_membership(p_organisation_id) THEN RAISE EXCEPTION 'Active membership required' USING ERRCODE='insufficient_privilege'; END IF;
  IF length(trim(coalesce(p_full_name,''))) NOT BETWEEN 2 AND 100 OR length(coalesce(p_phone_number,''))>20 OR length(coalesce(p_student_id_number,''))>80 OR length(coalesce(p_department,''))>120 THEN
    RAISE EXCEPTION 'Invalid profile fields' USING ERRCODE='check_violation';
  END IF;
  UPDATE public.profiles SET full_name=trim(p_full_name),phone_number=nullif(trim(p_phone_number),'') WHERE id=auth.uid();
  UPDATE public.organisation_memberships SET student_id_number=nullif(trim(p_student_id_number),''),department=nullif(trim(p_department),''),updated_at=clock_timestamp()
    WHERE organisation_id=p_organisation_id AND user_id=auth.uid() AND status='ACTIVE';
  IF NOT FOUND THEN RAISE EXCEPTION 'Active membership required' USING ERRCODE='insufficient_privilege'; END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.get_own_organisation_profile(uuid),public.update_own_organisation_profile(uuid,text,text,text,text),public.get_organisation_member_details(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_organisation_profile(uuid),public.update_own_organisation_profile(uuid,text,text,text,text),public.get_organisation_member_details(uuid,uuid) TO authenticated;
COMMIT;
