-- CampusFix Migration 24
-- Reconcile application privileges across deployment environments.
-- Preserve explicitly required application permissions.

BEGIN;

-- 1. Remove excessive anonymous table access.

REVOKE SELECT, INSERT, UPDATE, DELETE ON
    public.assignments,
    public.campus_locations,
    public.categories,
    public.issue_group_members,
    public.issue_groups,
    public.issue_updates,
    public.issues,
    public.notifications,
    public.profiles,
    public.ticket_counters
FROM anon;

-- 2. Restrict authenticated table permissions.

REVOKE INSERT, UPDATE, DELETE
ON public.issue_updates FROM authenticated;

REVOKE DELETE
ON public.issues FROM authenticated;

REVOKE INSERT, DELETE
ON public.notifications FROM authenticated;

REVOKE INSERT, DELETE
ON public.profiles FROM authenticated;

REVOKE SELECT, INSERT, UPDATE, DELETE
ON public.ticket_counters FROM authenticated;

-- 3. Remove unnecessary service-role table access.

REVOKE SELECT, INSERT, UPDATE, DELETE ON
    public.api_rate_limits,
    public.assignments,
    public.campus_locations,
    public.categories,
    public.issue_updates,
    public.notifications,
    public.organisation_application_limits,
    public.organisation_invitation_accept_limits,
    public.organisation_invitation_delivery_limits,
    public.organisation_invitation_events,
    public.organisation_membership_audit,
    public.organisation_settings_audit,
    public.platform_security_events,
    public.profile_security_audit,
    public.profiles,
    public.retained_issue_archives,
    public.student_enrolment_attempts,
    public.student_enrolment_events,
    public.student_enrolment_tokens,
    public.student_membership_request_limits,
    public.ticket_counters
FROM service_role;

REVOKE UPDATE, DELETE ON
    public.issue_group_members,
    public.issue_groups
FROM service_role;

REVOKE INSERT, DELETE
ON public.issues FROM service_role;

REVOKE DELETE
ON public.organisation_ticket_counters
FROM service_role;

-- 4. Remove excessive default application privileges.

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
IN SCHEMA public
REVOKE ALL ON TABLES
FROM anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
IN SCHEMA public
REVOKE ALL ON SEQUENCES
FROM anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
IN SCHEMA public
REVOKE ALL ON FUNCTIONS
FROM anon, authenticated, service_role;

-- 5. Remove unnecessary service-role function execution.

REVOKE EXECUTE ON FUNCTION public.accept_organisation_admin_invitation(p_token text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.accept_student_enrolment_token(p_token text, p_student_id text, p_department text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.archive_issue_before_delete() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.assert_issue_attachment_paths(p_issue_id uuid, p_paths text[], p_maximum integer) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.can_access_issue_object(p_name text, p_action text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.can_admin_view_profile(p_user_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.create_student_enrolment_token(p_organisation_id uuid, p_email text, p_max_uses integer) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.create_tenant_admin_invitation(p_organisation_id uuid, p_email text, p_token_hash text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.enforce_issue_identity_immutable() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.enforce_tenant_issue_submission() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.generate_ticket_number() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.get_organisation_admin_settings(p_organisation_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.get_organisation_admin_settings_v2(p_organisation_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.get_organisation_member_details(p_organisation_id uuid, p_user_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.get_own_organisation_profile(p_organisation_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.is_valid_issue_transition(p_from public.issue_status, p_to public.issue_status) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.list_organisation_members(p_organisation_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.list_organisation_members_v2(p_organisation_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.list_student_enrolment_tokens(p_organisation_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.list_tenant_admin_invitations(p_organisation_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.log_issue_lifecycle_update() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.log_profile_security_change() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.organisation_ai_enabled(p_organisation_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.owner_dashboard_stats() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.owner_decide_organisation_application(p_application_id uuid, p_approve boolean, p_token_hash text, p_reason text, p_verified boolean) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.owner_list_organisation_applications() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.owner_list_organisations() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.owner_recent_security_events() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.owner_set_organisation_status(p_organisation_id uuid, p_status text, p_reason text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.prevent_audit_tampering() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.protect_issue_insert_integrity() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.protect_issue_integrity() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.protect_notification_integrity() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.protect_profile_insert_security() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.protect_profile_security() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.protect_transition_organisation_id() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.record_organisation_application_review() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.request_student_membership(p_slug text, p_student_id text, p_department text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.revoke_student_enrolment_token(p_organisation_id uuid, p_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.revoke_tenant_admin_invitation(p_organisation_id uuid, p_invitation_id uuid) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.rotate_tenant_admin_invitation(p_organisation_id uuid, p_invitation_id uuid, p_token_hash text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.stamp_issue_child_organisation() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.submit_organisation_application(p_name text, p_slug text, p_type text, p_applicant_email text, p_admin_email text, p_details jsonb) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.tenant_inviter_must_be_active_admin() FROM service_role;
REVOKE EXECUTE ON FUNCTION public.update_organisation_admin_settings(p_organisation_id uuid, p_name text, p_ticket_prefix text, p_ai_enabled boolean) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.update_organisation_admin_settings_v2(p_organisation_id uuid, p_name text, p_ticket_prefix text, p_ai_enabled boolean, p_student_registration_policy text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.update_organisation_membership(p_organisation_id uuid, p_user_id uuid, p_role text, p_status text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.update_own_organisation_profile(p_organisation_id uuid, p_full_name text, p_phone_number text, p_student_id_number text, p_department text) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.update_tenant_issue(p_issue_id uuid, p_organisation_id uuid, p_changes jsonb, p_comment text, p_is_internal boolean, p_assigned_contact text, p_assignment_notes text) FROM service_role;

COMMIT;
