// Generated from the isolated Supabase schema; tenant tables only.
import type { Json } from './database.types';

export type GeneratedTenantTables = {
"organisations": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"branding": NonNullable<Json>,"contact_info": NonNullable<Json>,"created_at": string,"id": string,"name": string,"official_email": string | null,"organisation_type": string,"slug": string,"status": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"branding"?: NonNullable<Json>,"contact_info"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"name": string,"official_email"?: string | null,"organisation_type": string,"slug": string,"status"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"branding"?: NonNullable<Json>,"contact_info"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"name"?: string,"official_email"?: string | null,"organisation_type"?: string,"slug"?: string,"status"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisations_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                };
"organisation_memberships": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"department": string | null,"id": string,"invited_by": string | null,"joined_at": string | null,"organisation_id": string,"role": string,"status": string,"student_id_number": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"department"?: string | null,"id"?: string,"invited_by"?: string | null,"joined_at"?: string | null,"organisation_id": string,"role": string,"status"?: string,"student_id_number"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"department"?: string | null,"id"?: string,"invited_by"?: string | null,"joined_at"?: string | null,"organisation_id"?: string,"role"?: string,"status"?: string,"student_id_number"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_memberships_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_memberships_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_memberships_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                };
"platform_owners": {
                  Row: {
                    "created_at": string,"granted_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"granted_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_owners_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_owners_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                };
"organisation_settings": {
                  Row: {
                    "ai_configuration": NonNullable<Json>,"ai_enabled": boolean,"attachment_retention_days": number | null,"branding": NonNullable<Json>,"invitations_required": boolean,"notification_preferences": NonNullable<Json>,"organisation_id": string,"student_registration_policy": string,"ticket_numbering": NonNullable<Json>,"updated_at": string,"verified_email_domains": (string)[],"workflow_settings": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_configuration"?: NonNullable<Json>,"ai_enabled"?: boolean,"attachment_retention_days"?: number | null,"branding"?: NonNullable<Json>,"invitations_required"?: boolean,"notification_preferences"?: NonNullable<Json>,"organisation_id": string,"student_registration_policy"?: string,"ticket_numbering"?: NonNullable<Json>,"updated_at"?: string,"verified_email_domains"?: (string)[],"workflow_settings"?: NonNullable<Json>
                  }
                  Update: {
                    "ai_configuration"?: NonNullable<Json>,"ai_enabled"?: boolean,"attachment_retention_days"?: number | null,"branding"?: NonNullable<Json>,"invitations_required"?: boolean,"notification_preferences"?: NonNullable<Json>,"organisation_id"?: string,"student_registration_policy"?: string,"ticket_numbering"?: NonNullable<Json>,"updated_at"?: string,"verified_email_domains"?: (string)[],"workflow_settings"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_settings_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: true
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                };
"organisation_applications": {
                  Row: {
                    "applicant_email": string,"applicant_id": string | null,"created_at": string,"id": string,"organisation_details": NonNullable<Json>,"organisation_id": string | null,"proposed_admin_email": string,"rejection_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"verification_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applicant_email": string,"applicant_id"?: string | null,"created_at"?: string,"id"?: string,"organisation_details": NonNullable<Json>,"organisation_id"?: string | null,"proposed_admin_email": string,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"verification_status"?: string
                  }
                  Update: {
                    "applicant_email"?: string,"applicant_id"?: string | null,"created_at"?: string,"id"?: string,"organisation_details"?: NonNullable<Json>,"organisation_id"?: string | null,"proposed_admin_email"?: string,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"verification_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_applications_applicant_id_fkey"
      columns: ["applicant_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_applications_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_applications_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "platform_owners"
      referencedColumns: ["user_id"]
    }
                  ]
                };
"organisation_admin_invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"intended_role": string,"inviter_membership_id": string,"organisation_id": string,"revoked_at": string | null,"status": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"expires_at": string,"id"?: string,"intended_role"?: string,"inviter_membership_id": string,"organisation_id": string,"revoked_at"?: string | null,"status"?: string,"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"intended_role"?: string,"inviter_membership_id"?: string,"organisation_id"?: string,"revoked_at"?: string | null,"status"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_admin_invitation_organisation_id_inviter_memb_fkey"
      columns: ["organisation_id","inviter_membership_id"]
isOneToOne: false
      referencedRelation: "organisation_memberships"
      referencedColumns: ["organisation_id","id"]
    },{
      foreignKeyName: "organisation_admin_invitations_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                };
"organisation_membership_audit": {
                  Row: {
                    "actor_id": string,"created_at": string,"id": string,"new_role": string,"new_status": string,"organisation_id": string,"previous_role": string,"previous_status": string,"target_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"created_at"?: string,"id"?: string,"new_role": string,"new_status": string,"organisation_id": string,"previous_role": string,"previous_status": string,"target_id": string
                  }
                  Update: {
                    "actor_id"?: string,"created_at"?: string,"id"?: string,"new_role"?: string,"new_status"?: string,"organisation_id"?: string,"previous_role"?: string,"previous_status"?: string,"target_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_membership_audit_organisation_id_actor_id_fkey"
      columns: ["organisation_id","actor_id"]
isOneToOne: false
      referencedRelation: "organisation_memberships"
      referencedColumns: ["organisation_id","user_id"]
    },{
      foreignKeyName: "organisation_membership_audit_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_membership_audit_organisation_id_target_id_fkey"
      columns: ["organisation_id","target_id"]
isOneToOne: false
      referencedRelation: "organisation_memberships"
      referencedColumns: ["organisation_id","user_id"]
    }
                  ]
                };
"organisation_settings_audit": {
                  Row: {
                    "actor_id": string,"created_at": string,"id": string,"new_settings": NonNullable<Json>,"old_settings": NonNullable<Json>,"organisation_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"created_at"?: string,"id"?: string,"new_settings": NonNullable<Json>,"old_settings": NonNullable<Json>,"organisation_id": string
                  }
                  Update: {
                    "actor_id"?: string,"created_at"?: string,"id"?: string,"new_settings"?: NonNullable<Json>,"old_settings"?: NonNullable<Json>,"organisation_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_settings_audit_organisation_id_actor_id_fkey"
      columns: ["organisation_id","actor_id"]
isOneToOne: false
      referencedRelation: "organisation_memberships"
      referencedColumns: ["organisation_id","user_id"]
    },{
      foreignKeyName: "organisation_settings_audit_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                };
"student_membership_request_limits": {
                  Row: {
                    "request_count": number,"user_id": string,"window_started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "request_count": number,"user_id": string,"window_started_at": string
                  }
                  Update: {
                    "request_count"?: number,"user_id"?: string,"window_started_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_membership_request_limits_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                };
};
