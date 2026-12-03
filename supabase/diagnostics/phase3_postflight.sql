-- Read-only checks, not proof of tenant isolation; use only after separately approved deployment.
BEGIN READ ONLY;
SELECT 'issues' AS table_name,count(*) AS total,count(*) FILTER (WHERE organisation_id IS NULL) AS unowned FROM public.issues
UNION ALL SELECT 'assignments',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.assignments
UNION ALL SELECT 'issue_updates',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.issue_updates
UNION ALL SELECT 'notifications',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.notifications
UNION ALL SELECT 'issue_groups',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.issue_groups
UNION ALL SELECT 'issue_group_members',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.issue_group_members
UNION ALL SELECT 'categories',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.categories
UNION ALL SELECT 'campus_locations',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.campus_locations
UNION ALL SELECT 'ticket_counters',count(*),count(*) FILTER (WHERE organisation_id IS NULL) FROM public.ticket_counters
UNION ALL SELECT 'retained_issue_archives (ownership unresolved)',count(*),NULL::bigint FROM public.retained_issue_archives
UNION ALL SELECT 'profile_security_audit (ownership unresolved)',count(*),NULL::bigint FROM public.profile_security_audit
UNION ALL SELECT 'api_rate_limits (global)',count(*),NULL::bigint FROM public.api_rate_limits;
SELECT role,status,count(*) FROM public.organisation_memberships WHERE organisation_id='cf000000-0000-4000-8000-000000000001' GROUP BY role,status ORDER BY role,status;
COMMIT;
