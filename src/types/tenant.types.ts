export type OrganisationStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
export type OrganisationRole = 'ORG_ADMIN' | 'STUDENT';
export type MembershipStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED';
export type TenantJsonValue = string | number | boolean | null | TenantJson | TenantJsonValue[];
export type TenantJson = { [key: string]: TenantJsonValue | undefined };

export interface Organisation {
  id: string; name: string; slug: string; organisation_type: string;
  official_email: string | null; website: string | null; contact_info: TenantJson;
  status: OrganisationStatus; branding: TenantJson; created_at: string; updated_at: string;
  approved_at: string | null; approved_by: string | null;
}
export interface OrganisationMembership {
  id: string; organisation_id: string; user_id: string; role: OrganisationRole;
  status: MembershipStatus; student_id_number: string | null; department: string | null;
  joined_at: string | null; updated_at: string; invited_by: string | null;
  approved_by: string | null; approved_at: string | null;
}
export interface PlatformOwner { user_id: string; created_at: string; granted_by: string | null }
export interface OrganisationSettings {
  organisation_id: string; branding: TenantJson;
  student_registration_policy: 'DISABLED' | 'INVITATION_ONLY' | 'APPROVAL_REQUIRED' | 'VERIFIED_DOMAIN';
  verified_email_domains: string[]; invitations_required: boolean; ticket_numbering: TenantJson;
  workflow_settings: TenantJson; attachment_retention_days: number | null;
  notification_preferences: TenantJson; ai_enabled: boolean; ai_configuration: TenantJson; updated_at: string;
}
export interface OrganisationApplication {
  id: string; organisation_id: string | null; organisation_details: TenantJson;
  applicant_id: string | null; applicant_email: string; proposed_admin_email: string;
  verification_status: 'PENDING' | 'VERIFIED' | 'FAILED'; status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejection_reason: string | null; created_at: string; reviewed_at: string | null; reviewed_by: string | null;
}
export interface OrganisationAdminInvitation {
  id: string; organisation_id: string; inviter_membership_id: string; email: string;
  intended_role: 'ORG_ADMIN'; token_hash: string; status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';
  expires_at: string; accepted_at: string | null; revoked_at: string | null; created_at: string;
}
