-- Read-only inventory of issue-attachments metadata and known database references.
-- Run only with a separately authorised read-only database connection; output is
-- sensitive operational data. No object is declared safe to delete by this script.
\set ON_ERROR_STOP on
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;

-- Reject unknown snapshot shapes rather than silently treating their objects as
-- unreferenced. Historic snapshots without an organisation ID are allowed but
-- reported as having unverified ownership.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.issues i
    WHERE i.organisation_id IS NULL OR i.photo_urls IS NULL OR i.resolution_photo_urls IS NULL
       OR array_position(i.photo_urls, NULL) IS NOT NULL OR array_position(i.resolution_photo_urls, NULL) IS NOT NULL
  ) OR EXISTS (
    SELECT 1 FROM public.issue_updates u
    LEFT JOIN public.issues i ON i.id=u.issue_id
    WHERE u.attachment_urls IS NULL OR array_position(u.attachment_urls, NULL) IS NOT NULL
       OR i.id IS NULL OR u.organisation_id IS DISTINCT FROM i.organisation_id
  ) THEN RAISE EXCEPTION 'Attachment inventory aborted: null ownership or malformed live references'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.retained_issue_archives a
    WHERE jsonb_typeof(a.issue_snapshot) IS DISTINCT FROM 'object'
       OR jsonb_typeof(a.issue_snapshot->'photo_urls') IS DISTINCT FROM 'array'
       OR jsonb_typeof(a.issue_snapshot->'resolution_photo_urls') IS DISTINCT FROM 'array'
       OR jsonb_typeof(a.audit_snapshot) IS DISTINCT FROM 'array'
       OR a.issue_snapshot->>'id' IS DISTINCT FROM a.original_issue_id::text
       OR (a.issue_snapshot->>'organisation_id' IS NOT NULL AND a.issue_snapshot->>'organisation_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
  ) THEN RAISE EXCEPTION 'Attachment inventory aborted: malformed or unrecognised archive snapshot'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.retained_issue_archives a
    CROSS JOIN LATERAL jsonb_array_elements(a.issue_snapshot->'photo_urls' || a.issue_snapshot->'resolution_photo_urls') v
    WHERE jsonb_typeof(v) IS DISTINCT FROM 'string'
  ) OR EXISTS (
    SELECT 1 FROM public.retained_issue_archives a
    CROSS JOIN LATERAL jsonb_array_elements(a.audit_snapshot) v
    WHERE jsonb_typeof(v) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v->'attachment_urls') IS DISTINCT FROM 'array'
       OR v->>'issue_id' IS DISTINCT FROM a.original_issue_id::text
  ) THEN RAISE EXCEPTION 'Attachment inventory aborted: malformed archive references'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.retained_issue_archives a
    CROSS JOIN LATERAL jsonb_array_elements(a.audit_snapshot) v
    CROSS JOIN LATERAL jsonb_array_elements(v->'attachment_urls') item
    WHERE jsonb_typeof(item) IS DISTINCT FROM 'string'
  ) THEN RAISE EXCEPTION 'Attachment inventory aborted: malformed archived audit attachment'; END IF;
END $$;

-- One row per distinct object path, including missing objects and every bucket
-- object without a known reference. Multiple references and unresolved archived
-- ownership are explicit; no outcome is an instruction to delete an object.
WITH reference_rows AS (
  SELECT i.id AS issue_id, i.organisation_id::text AS organisation_id, 'issue_photo'::text AS source, p.path
  FROM public.issues i CROSS JOIN LATERAL unnest(i.photo_urls) p(path)
  UNION ALL
  SELECT i.id, i.organisation_id::text, 'issue_resolution', p.path
  FROM public.issues i CROSS JOIN LATERAL unnest(i.resolution_photo_urls) p(path)
  UNION ALL
  SELECT u.issue_id, i.organisation_id::text, 'issue_update', p.path
  FROM public.issue_updates u JOIN public.issues i ON i.id=u.issue_id
  CROSS JOIN LATERAL unnest(u.attachment_urls) p(path)
  UNION ALL
  SELECT a.original_issue_id, a.issue_snapshot->>'organisation_id', 'archived_issue_photo', p.path
  FROM public.retained_issue_archives a CROSS JOIN LATERAL jsonb_array_elements_text(a.issue_snapshot->'photo_urls') p(path)
  UNION ALL
  SELECT a.original_issue_id, a.issue_snapshot->>'organisation_id', 'archived_issue_resolution', p.path
  FROM public.retained_issue_archives a CROSS JOIN LATERAL jsonb_array_elements_text(a.issue_snapshot->'resolution_photo_urls') p(path)
  UNION ALL
  SELECT a.original_issue_id, a.issue_snapshot->>'organisation_id', 'archived_issue_update', p.path
  FROM public.retained_issue_archives a
  CROSS JOIN LATERAL jsonb_array_elements(a.audit_snapshot) u
  CROSS JOIN LATERAL jsonb_array_elements_text(u->'attachment_urls') p(path)
), checked AS (
 SELECT *,
   CASE WHEN path ~ ('^issues/' || issue_id::text || '/[A-Za-z0-9._-]{1,200}$') AND position('..' IN path)=0 THEN 'legacy'
        WHEN organisation_id IS NOT NULL AND path ~ ('^organisations/' || organisation_id || '/issues/' || issue_id::text || '/[A-Za-z0-9._-]{1,200}$') AND position('..' IN path)=0 THEN 'tenant'
        ELSE 'unrecognised_or_mismatched' END AS path_class
 FROM reference_rows
), grouped AS (
 SELECT path, count(*) AS reference_count, count(DISTINCT issue_id) AS distinct_issue_count,
   bool_or(organisation_id IS NULL) AS ownership_unverified,
   bool_or(path_class='unrecognised_or_mismatched') AS path_or_ownership_mismatch,
   jsonb_agg(jsonb_build_object('issue_id',issue_id,'organisation_id',organisation_id,'source',source,'path_class',path_class) ORDER BY issue_id,source) AS reference_details
 FROM checked GROUP BY path
), objects AS (
 SELECT name, id, created_at, updated_at, metadata FROM storage.objects WHERE bucket_id='issue-attachments'
)
SELECT transaction_timestamp() AS snapshot_time, coalesce(o.name,g.path) AS object_path,
       o.id IS NOT NULL AS metadata_present,
       coalesce(g.reference_count,0) AS reference_count,
       coalesce(g.distinct_issue_count,0) AS distinct_issue_count,
       coalesce(g.distinct_issue_count,0)>1 AS ambiguous_multiple_issues,
       coalesce(g.ownership_unverified,false) AS ownership_unverified,
       coalesce(g.path_or_ownership_mismatch,false) AS path_or_ownership_mismatch,
       g.path IS NULL AS unreferenced_by_known_records_review_only,
       o.created_at AS object_created_at, o.updated_at AS object_updated_at,
       o.metadata->>'size' AS object_size, o.metadata->>'mimetype' AS object_mimetype,
       coalesce(g.reference_details,'[]'::jsonb) AS reference_details,
       o.id AS object_id, o.metadata AS object_metadata
FROM objects o FULL JOIN grouped g ON g.path=o.name
ORDER BY object_path;
COMMIT;
