-- Additive protection for baselines with migration 08 but without recovery migration 09.
-- Does not replace lifecycle triggers or change permissions.
BEGIN;
CREATE FUNCTION public.enforce_issue_identity_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.ticket_number IS DISTINCT FROM OLD.ticket_number
     OR NEW.reporter_id IS DISTINCT FROM OLD.reporter_id
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.description IS DISTINCT FROM OLD.description
     OR NEW.building IS DISTINCT FROM OLD.building
     OR NEW.floor IS DISTINCT FROM OLD.floor
     OR NEW.room_or_area IS DISTINCT FROM OLD.room_or_area
     OR NEW.coordinates IS DISTINCT FROM OLD.coordinates
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Core issue identity and report metadata are immutable.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_issue_identity_immutable() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tr_enforce_issue_identity_immutable
BEFORE UPDATE ON public.issues
FOR EACH ROW EXECUTE FUNCTION public.enforce_issue_identity_immutable();
COMMIT;
