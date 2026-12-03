-- Isolated preparation for the coordinated tenant authorization cutover.
-- This does not replace the legacy ticket trigger or expose an RPC to browsers.
BEGIN;

LOCK TABLE public.organisations, public.issues, public.ticket_counters IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
  IF (SELECT count(*) FROM public.organisations) <> 1 OR NOT EXISTS (
    SELECT 1 FROM public.organisations
    WHERE id = 'cf000000-0000-4000-8000-000000000001'::uuid AND slug = 'kalvium'
  ) THEN
    RAISE EXCEPTION 'Ticket counter seed requires a reviewed, single-Kalvium baseline';
  END IF;
  IF EXISTS (SELECT 1 FROM public.issues WHERE ticket_number !~ '^CF-[0-9]{4}-[0-9]+$') THEN
    RAISE EXCEPTION 'Nonstandard legacy ticket numbers require manual counter reconciliation';
  END IF;
END $$;

CREATE TABLE public.organisation_ticket_counters (
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 9999),
  current_val bigint NOT NULL DEFAULT 0 CHECK (current_val BETWEEN 0 AND 999999999999),
  PRIMARY KEY (organisation_id, year)
);
ALTER TABLE public.organisation_ticket_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organisation_ticket_counters FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.organisation_ticket_counters TO service_role;

-- Preserve the greatest observed sequence even if the historical counter drifted.
INSERT INTO public.organisation_ticket_counters (organisation_id, year, current_val)
SELECT 'cf000000-0000-4000-8000-000000000001'::uuid, years.year,
       greatest(coalesce(tc.current_val, 0), coalesce(observed.current_val, 0))
FROM (
  SELECT year FROM public.ticket_counters
  UNION
  SELECT substring(ticket_number FROM 4 FOR 4)::integer FROM public.issues
) years
LEFT JOIN public.ticket_counters tc ON tc.year = years.year
LEFT JOIN (
  SELECT substring(ticket_number FROM 4 FOR 4)::integer AS year,
         max(substring(ticket_number FROM 9)::numeric) AS current_val
  FROM public.issues GROUP BY 1
) observed ON observed.year = years.year;

-- Explicit service-only reservation. Future issue creation must authorize the
-- organisation before calling this; service-role execution bypasses RLS.
CREATE FUNCTION public.reserve_organisation_ticket(p_organisation_id uuid, p_year integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, auth AS $$
DECLARE v_prefix text; v_sequence bigint;
BEGIN
  IF NOT public.is_trusted_service_context() THEN
    RAISE EXCEPTION 'Trusted service context required' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 9999 THEN
    RAISE EXCEPTION 'Invalid ticket year' USING ERRCODE = 'check_violation';
  END IF;
  SELECT coalesce(nullif(s.ticket_numbering->>'prefix', ''), 'CF') INTO v_prefix
  FROM public.organisations o JOIN public.organisation_settings s ON s.organisation_id = o.id
  WHERE o.id = p_organisation_id AND o.status = 'ACTIVE';
  IF NOT FOUND OR v_prefix !~ '^[A-Z0-9]{2,12}$' THEN
    RAISE EXCEPTION 'Organisation unavailable or ticket prefix invalid' USING ERRCODE = 'check_violation';
  END IF;
  INSERT INTO public.organisation_ticket_counters (organisation_id, year, current_val)
  VALUES (p_organisation_id, p_year, 1)
  ON CONFLICT (organisation_id, year) DO UPDATE
    SET current_val = public.organisation_ticket_counters.current_val + 1
  RETURNING current_val INTO v_sequence;
  RETURN v_prefix || '-' || p_year::text || '-' ||
    CASE WHEN length(v_sequence::text) < 4 THEN lpad(v_sequence::text, 4, '0') ELSE v_sequence::text END;
END $$;
ALTER FUNCTION public.reserve_organisation_ticket(uuid, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.reserve_organisation_ticket(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_organisation_ticket(uuid, integer) TO service_role;
COMMIT;
