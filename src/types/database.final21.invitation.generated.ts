
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "admin_invitations": {
                  Row: {
                    "accepted_at": string | null,"auth_user_id": string | null,"created_at": string,"email": string,"expires_at": string,"full_name": string,"id": string,"invited_by": string,"revoked_at": string | null,"status": string,"token_hash": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"auth_user_id"?: string | null,"created_at"?: string,"email": string,"expires_at": string,"full_name": string,"id"?: string,"invited_by": string,"revoked_at"?: string | null,"status"?: string,"token_hash": string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"auth_user_id"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"full_name"?: string,"id"?: string,"invited_by"?: string,"revoked_at"?: string | null,"status"?: string,"token_hash"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"api_rate_limits": {
                  Row: {
                    "action": string,"request_count": number,"subject_id": string,"window_started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"request_count": number,"subject_id": string,"window_started_at": string
                  }
                  Update: {
                    "action"?: string,"request_count"?: number,"subject_id"?: string,"window_started_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"assignments": {
                  Row: {
                    "assigned_at": string,"assigned_by": string,"assigned_person_contact": string | null,"assigned_person_name": string | null,"department": string,"id": string,"issue_id": string,"notes": string | null,"organisation_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string,"assigned_by": string,"assigned_person_contact"?: string | null,"assigned_person_name"?: string | null,"department": string,"id"?: string,"issue_id": string,"notes"?: string | null,"organisation_id": string
                  }
                  Update: {
                    "assigned_at"?: string,"assigned_by"?: string,"assigned_person_contact"?: string | null,"assigned_person_name"?: string | null,"department"?: string,"id"?: string,"issue_id"?: string,"notes"?: string | null,"organisation_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_issue_id_fkey"
      columns: ["issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_organisation_issue_fkey"
      columns: ["organisation_id","issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["organisation_id","id"]
    }
                  ]
                },"campus_locations": {
                  Row: {
                    "building": string,"created_at": string,"created_by": string | null,"floor": string,"id": string,"is_active": boolean,"organisation_id": string,"room_or_area": string,"updated_at": string,"zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "building": string,"created_at"?: string,"created_by"?: string | null,"floor": string,"id"?: string,"is_active"?: boolean,"organisation_id": string,"room_or_area": string,"updated_at"?: string,"zone": string
                  }
                  Update: {
                    "building"?: string,"created_at"?: string,"created_by"?: string | null,"floor"?: string,"id"?: string,"is_active"?: boolean,"organisation_id"?: string,"room_or_area"?: string,"updated_at"?: string,"zone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campus_locations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campus_locations_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"default_department": string | null,"description": string | null,"id": string,"is_active": boolean,"name": string,"organisation_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"default_department"?: string | null,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"organisation_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"default_department"?: string | null,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"organisation_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categories_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"issue_group_members": {
                  Row: {
                    "added_at": string,"group_id": string,"id": string,"issue_id": string,"organisation_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"group_id": string,"id"?: string,"issue_id": string,"organisation_id": string
                  }
                  Update: {
                    "added_at"?: string,"group_id"?: string,"id"?: string,"issue_id"?: string,"organisation_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_members_organisation_group_fkey"
      columns: ["organisation_id","group_id"]
isOneToOne: false
      referencedRelation: "issue_groups"
      referencedColumns: ["organisation_id","id"]
    },{
      foreignKeyName: "group_members_organisation_issue_fkey"
      columns: ["organisation_id","issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["organisation_id","id"]
    },{
      foreignKeyName: "issue_group_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "issue_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_group_members_issue_id_fkey"
      columns: ["issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_group_members_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"issue_groups": {
                  Row: {
                    "ai_confidence_score": number | null,"created_at": string,"created_by": string | null,"group_title": string,"id": string,"organisation_id": string,"primary_issue_id": string,"status": Database["public"]['Enums']["group_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_confidence_score"?: number | null,"created_at"?: string,"created_by"?: string | null,"group_title": string,"id"?: string,"organisation_id": string,"primary_issue_id": string,"status"?: Database["public"]['Enums']["group_status"],"updated_at"?: string
                  }
                  Update: {
                    "ai_confidence_score"?: number | null,"created_at"?: string,"created_by"?: string | null,"group_title"?: string,"id"?: string,"organisation_id"?: string,"primary_issue_id"?: string,"status"?: Database["public"]['Enums']["group_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "groups_organisation_primary_issue_fkey"
      columns: ["organisation_id","primary_issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["organisation_id","id"]
    },{
      foreignKeyName: "issue_groups_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_groups_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_groups_primary_issue_id_fkey"
      columns: ["primary_issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["id"]
    }
                  ]
                },"issue_updates": {
                  Row: {
                    "actor_context": string,"attachment_urls": (string)[],"author_id": string | null,"comment": string | null,"created_at": string,"id": string,"is_internal": boolean,"issue_id": string,"new_status": Database["public"]['Enums']["issue_status"] | null,"organisation_id": string,"previous_status": Database["public"]['Enums']["issue_status"] | null,"update_type": Database["public"]['Enums']["update_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_context"?: string,"attachment_urls"?: (string)[],"author_id"?: string | null,"comment"?: string | null,"created_at"?: string,"id"?: string,"is_internal"?: boolean,"issue_id": string,"new_status"?: Database["public"]['Enums']["issue_status"] | null,"organisation_id": string,"previous_status"?: Database["public"]['Enums']["issue_status"] | null,"update_type": Database["public"]['Enums']["update_type"]
                  }
                  Update: {
                    "actor_context"?: string,"attachment_urls"?: (string)[],"author_id"?: string | null,"comment"?: string | null,"created_at"?: string,"id"?: string,"is_internal"?: boolean,"issue_id"?: string,"new_status"?: Database["public"]['Enums']["issue_status"] | null,"organisation_id"?: string,"previous_status"?: Database["public"]['Enums']["issue_status"] | null,"update_type"?: Database["public"]['Enums']["update_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "issue_updates_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_updates_issue_id_fkey"
      columns: ["issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_updates_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "updates_organisation_issue_fkey"
      columns: ["organisation_id","issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["organisation_id","id"]
    }
                  ]
                },"issues": {
                  Row: {
                    "ai_status": string,"ai_suggested_category": string | null,"ai_suggested_department": string | null,"ai_suggested_priority": Database["public"]['Enums']["issue_priority"] | null,"ai_summary": string | null,"assigned_department": string | null,"assigned_to_name": string | null,"building": string,"category": string,"coordinates": Json | null,"created_at": string,"description": string,"floor": string,"id": string,"organisation_id": string,"photo_urls": (string)[],"priority": Database["public"]['Enums']["issue_priority"],"reopened_at": string | null,"reopened_reason": string | null,"reporter_id": string,"resolution_notes": string | null,"resolution_photo_urls": (string)[],"resolved_at": string | null,"room_or_area": string,"status": Database["public"]['Enums']["issue_status"],"ticket_number": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_status"?: string,"ai_suggested_category"?: string | null,"ai_suggested_department"?: string | null,"ai_suggested_priority"?: Database["public"]['Enums']["issue_priority"] | null,"ai_summary"?: string | null,"assigned_department"?: string | null,"assigned_to_name"?: string | null,"building": string,"category": string,"coordinates"?: Json | null,"created_at"?: string,"description": string,"floor": string,"id"?: string,"organisation_id": string,"photo_urls"?: (string)[],"priority"?: Database["public"]['Enums']["issue_priority"],"reopened_at"?: string | null,"reopened_reason"?: string | null,"reporter_id": string,"resolution_notes"?: string | null,"resolution_photo_urls"?: (string)[],"resolved_at"?: string | null,"room_or_area": string,"status"?: Database["public"]['Enums']["issue_status"],"ticket_number": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "ai_status"?: string,"ai_suggested_category"?: string | null,"ai_suggested_department"?: string | null,"ai_suggested_priority"?: Database["public"]['Enums']["issue_priority"] | null,"ai_summary"?: string | null,"assigned_department"?: string | null,"assigned_to_name"?: string | null,"building"?: string,"category"?: string,"coordinates"?: Json | null,"created_at"?: string,"description"?: string,"floor"?: string,"id"?: string,"organisation_id"?: string,"photo_urls"?: (string)[],"priority"?: Database["public"]['Enums']["issue_priority"],"reopened_at"?: string | null,"reopened_reason"?: string | null,"reporter_id"?: string,"resolution_notes"?: string | null,"resolution_photo_urls"?: (string)[],"resolved_at"?: string | null,"room_or_area"?: string,"status"?: Database["public"]['Enums']["issue_status"],"ticket_number"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "issues_organisation_ai_category_fkey"
      columns: ["organisation_id","ai_suggested_category"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["organisation_id","code"]
    },{
      foreignKeyName: "issues_organisation_category_fkey"
      columns: ["organisation_id","category"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["organisation_id","code"]
    },{
      foreignKeyName: "issues_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issues_organisation_reporter_fkey"
      columns: ["organisation_id","reporter_id"]
isOneToOne: false
      referencedRelation: "organisation_memberships"
      referencedColumns: ["organisation_id","user_id"]
    },{
      foreignKeyName: "issues_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"id": string,"is_read": boolean,"issue_id": string | null,"message": string,"organisation_id": string,"read_at": string | null,"title": string,"type": Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_read"?: boolean,"issue_id"?: string | null,"message": string,"organisation_id": string,"read_at"?: string | null,"title": string,"type"?: Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_read"?: boolean,"issue_id"?: string | null,"message"?: string,"organisation_id"?: string,"read_at"?: string | null,"title"?: string,"type"?: Database["public"]['Enums']["notification_type"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_issue_id_fkey"
      columns: ["issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_organisation_issue_fkey"
      columns: ["organisation_id","issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["organisation_id","id"]
    },{
      foreignKeyName: "notifications_organisation_recipient_fkey"
      columns: ["organisation_id","user_id"]
isOneToOne: false
      referencedRelation: "organisation_memberships"
      referencedColumns: ["organisation_id","user_id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organisation_admin_invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"intended_role": string,"inviter_membership_id": string | null,"organisation_id": string,"owner_inviter_id": string | null,"revoked_at": string | null,"status": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email": string,"expires_at": string,"id"?: string,"intended_role"?: string,"inviter_membership_id"?: string | null,"organisation_id": string,"owner_inviter_id"?: string | null,"revoked_at"?: string | null,"status"?: string,"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"intended_role"?: string,"inviter_membership_id"?: string | null,"organisation_id"?: string,"owner_inviter_id"?: string | null,"revoked_at"?: string | null,"status"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_admin_invitation_organisation_id_inviter_memb_fkey"
      columns: ["organisation_id","inviter_membership_id"]
isOneToOne: false
      referencedRelation: "organisation_memberships"
      referencedColumns: ["organisation_id","id"]
    },{
      foreignKeyName: "organisation_admin_invitations_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_admin_invitations_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_admin_invitations_owner_inviter_id_fkey"
      columns: ["owner_inviter_id"]
isOneToOne: false
      referencedRelation: "platform_owners"
      referencedColumns: ["user_id"]
    }
                  ]
                },"organisation_application_limits": {
                  Row: {
                    "request_count": number,"subject": string,"window_started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "request_count": number,"subject": string,"window_started_at": string
                  }
                  Update: {
                    "request_count"?: number,"subject"?: string,"window_started_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"organisation_applications": {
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
                },"organisation_invitation_accept_limits": {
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
      foreignKeyName: "organisation_invitation_accept_limits_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organisation_invitation_delivery_limits": {
                  Row: {
                    "organisation_id": string,"request_count": number,"window_started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "organisation_id": string,"request_count": number,"window_started_at": string
                  }
                  Update: {
                    "organisation_id"?: string,"request_count"?: number,"window_started_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_invitation_delivery_limits_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"organisation_invitation_events": {
                  Row: {
                    "actor_id": string,"created_at": string,"event": string,"id": string,"invitation_id": string,"organisation_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"created_at"?: string,"event": string,"id"?: string,"invitation_id": string,"organisation_id": string
                  }
                  Update: {
                    "actor_id"?: string,"created_at"?: string,"event"?: string,"id"?: string,"invitation_id"?: string,"organisation_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_invitation_event_organisation_id_invitation_i_fkey"
      columns: ["organisation_id","invitation_id"]
isOneToOne: false
      referencedRelation: "organisation_admin_invitations"
      referencedColumns: ["organisation_id","id"]
    },{
      foreignKeyName: "organisation_invitation_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_invitation_events_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"organisation_membership_audit": {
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
                },"organisation_memberships": {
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
                },"organisation_settings": {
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
                },"organisation_settings_audit": {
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
                },"organisation_ticket_counters": {
                  Row: {
                    "current_val": number,"organisation_id": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "current_val"?: number,"organisation_id": string,"year": number
                  }
                  Update: {
                    "current_val"?: number,"organisation_id"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_ticket_counters_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"organisations": {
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
                },"platform_owners": {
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
                },"platform_security_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"event": string,"id": string,"organisation_id": string | null,"reason": string | null,"target_user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"event": string,"id"?: string,"organisation_id"?: string | null,"reason"?: string | null,"target_user_id"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"event"?: string,"id"?: string,"organisation_id"?: string | null,"reason"?: string | null,"target_user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_security_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_security_events_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_security_events_target_user_id_fkey"
      columns: ["target_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_security_audit": {
                  Row: {
                    "actor_context": string,"actor_id": string | null,"created_at": string,"id": string,"new_is_active": boolean | null,"new_role": Database["public"]['Enums']["user_role"] | null,"old_is_active": boolean | null,"old_role": Database["public"]['Enums']["user_role"] | null,"target_profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_context": string,"actor_id"?: string | null,"created_at"?: string,"id"?: string,"new_is_active"?: boolean | null,"new_role"?: Database["public"]['Enums']["user_role"] | null,"old_is_active"?: boolean | null,"old_role"?: Database["public"]['Enums']["user_role"] | null,"target_profile_id": string
                  }
                  Update: {
                    "actor_context"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: string,"new_is_active"?: boolean | null,"new_role"?: Database["public"]['Enums']["user_role"] | null,"old_is_active"?: boolean | null,"old_role"?: Database["public"]['Enums']["user_role"] | null,"target_profile_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"department": string | null,"email": string,"full_name": string,"id": string,"is_active": boolean,"phone_number": string | null,"role": Database["public"]['Enums']["user_role"],"student_id_number": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"department"?: string | null,"email": string,"full_name": string,"id": string,"is_active"?: boolean,"phone_number"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"student_id_number"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"department"?: string | null,"email"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"phone_number"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"student_id_number"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"retained_issue_archives": {
                  Row: {
                    "archived_at": string,"audit_snapshot": NonNullable<Json>,"deletion_actor_id": string | null,"deletion_context": string,"id": string,"issue_snapshot": NonNullable<Json>,"original_issue_id": string,"reporter_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string,"audit_snapshot"?: NonNullable<Json>,"deletion_actor_id"?: string | null,"deletion_context": string,"id"?: string,"issue_snapshot": NonNullable<Json>,"original_issue_id": string,"reporter_id"?: string | null
                  }
                  Update: {
                    "archived_at"?: string,"audit_snapshot"?: NonNullable<Json>,"deletion_actor_id"?: string | null,"deletion_context"?: string,"id"?: string,"issue_snapshot"?: NonNullable<Json>,"original_issue_id"?: string,"reporter_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"student_enrolment_attempts": {
                  Row: {
                    "attempts": number,"user_id": string,"window_started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts": number,"user_id": string,"window_started_at": string
                  }
                  Update: {
                    "attempts"?: number,"user_id"?: string,"window_started_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_enrolment_attempts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"student_enrolment_events": {
                  Row: {
                    "actor_id": string,"created_at": string,"event": string,"id": string,"organisation_id": string,"token_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"created_at"?: string,"event": string,"id"?: string,"organisation_id": string,"token_id": string
                  }
                  Update: {
                    "actor_id"?: string,"created_at"?: string,"event"?: string,"id"?: string,"organisation_id"?: string,"token_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_enrolment_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_enrolment_events_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_enrolment_events_token_id_fkey"
      columns: ["token_id"]
isOneToOne: false
      referencedRelation: "student_enrolment_tokens"
      referencedColumns: ["id"]
    }
                  ]
                },"student_enrolment_tokens": {
                  Row: {
                    "created_at": string,"email": string | null,"expires_at": string,"id": string,"issuer_membership_id": string,"max_uses": number,"organisation_id": string,"revoked_at": string | null,"token_hash": string,"uses": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"expires_at": string,"id"?: string,"issuer_membership_id": string,"max_uses": number,"organisation_id": string,"revoked_at"?: string | null,"token_hash": string,"uses"?: number
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"expires_at"?: string,"id"?: string,"issuer_membership_id"?: string,"max_uses"?: number,"organisation_id"?: string,"revoked_at"?: string | null,"token_hash"?: string,"uses"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_enrolment_tokens_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_enrolment_tokens_organisation_id_issuer_membership_fkey"
      columns: ["organisation_id","issuer_membership_id"]
isOneToOne: false
      referencedRelation: "organisation_memberships"
      referencedColumns: ["organisation_id","id"]
    }
                  ]
                },"student_membership_request_limits": {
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
                },"ticket_counters": {
                  Row: {
                    "current_val": number,"organisation_id": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "current_val"?: number,"organisation_id": string,"year": number
                  }
                  Update: {
                    "current_val"?: number,"organisation_id"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_counters_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_admin_invitation":
{ Args: { "p_auth_user_id": string,"p_token_hash": string }; Returns: string
                           },
"accept_organisation_admin_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"accept_student_enrolment_token":
{ Args: { "p_department": string,"p_student_id": string,"p_token": string }; Returns: string
                           },
"add_issue_note":
{ Args: { "p_comment": string,"p_is_internal"?: boolean,"p_issue_id": string }; Returns: {
              "actor_context": string,
"attachment_urls": (string)[],
"author_id": string | null,
"comment": string | null,
"created_at": string,
"id": string,
"is_internal": boolean,
"issue_id": string,
"new_status": Database["public"]['Enums']["issue_status"] | null,
"organisation_id": string,
"previous_status": Database["public"]['Enums']["issue_status"] | null,
"update_type": Database["public"]['Enums']["update_type"]
            }
                          SetofOptions: {
        from: "*"
        to: "issue_updates"
        isOneToOne: true
        isSetofReturn: false
      } },
"assert_issue_attachment_paths":
{ Args: { "p_issue_id": string,"p_maximum": number,"p_paths": (string)[] }; Returns: undefined
                           },
"attach_admin_invitation_user":
{ Args: { "p_auth_user_id": string,"p_invitation_id": string,"p_invited_by": string }; Returns: boolean
                           },
"authorize_tenant_ai_request":
{ Args: { "p_actor_id": string,"p_issue_id": string,"p_organisation_id": string }; Returns: boolean
                           },
"bootstrap_platform_owner":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"can_access_issue_object":
{ Args: { "p_action": string,"p_name": string }; Returns: boolean
                           },
"can_admin_view_profile":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"cleanup_campusfix_retention":
{ Args: { "p_archive_days"?: number,"p_rate_limit_hours"?: number }; Returns: {
              "archive_rows_deleted": number,"rate_limit_rows_deleted": number
            }[]
                           },
"consume_api_rate_limit":
{ Args: { "p_action": string }; Returns: boolean
                           },
"create_admin_invitation":
{ Args: { "p_email": string,"p_full_name": string,"p_invited_by": string,"p_token_hash": string }; Returns: string
                           },
"create_student_enrolment_token":
{ Args: { "p_email": string,"p_max_uses": number,"p_organisation_id": string }; Returns: {
              "id": string,"token": string
            }[]
                           },
"create_tenant_admin_invitation":
{ Args: { "p_email": string,"p_organisation_id": string,"p_token_hash": string }; Returns: string
                           },
"current_user_organisations":
{ Args: Record<PropertyKey, never>; Returns: {
              "membership_role": string,"membership_status": string,"organisation_id": string,"organisation_name": string,"organisation_status": string,"slug": string
            }[]
                           },
"emit_optional_issue_notification":
{ Args: { "p_event": string,"p_issue_id": string,"p_message": string,"p_title": string,"p_type": Database["public"]['Enums']["notification_type"],"p_user_id": string }; Returns: undefined
                           },
"get_organisation_admin_settings":
{ Args: { "p_organisation_id": string }; Returns: {
              "ai_enabled": boolean,"name": string,"ticket_prefix": string
            }[]
                           },
"get_organisation_admin_settings_v2":
{ Args: { "p_organisation_id": string }; Returns: {
              "ai_enabled": boolean,"name": string,"student_registration_policy": string,"ticket_prefix": string
            }[]
                           },
"get_organisation_admin_settings_v3":
{ Args: { "p_organisation_id": string }; Returns: {
              "ai_enabled": boolean,"contact_email": string,"contact_phone": string,"name": string,"notify_assignment_updates": boolean,"notify_status_updates": boolean,"student_registration_policy": string,"ticket_prefix": string
            }[]
                           },
"get_organisation_contact":
{ Args: { "p_organisation_id": string }; Returns: {
              "contact_email": string,"contact_phone": string
            }[]
                           },
"get_organisation_member_details":
{ Args: { "p_organisation_id": string,"p_user_id": string }; Returns: {
              "department": string,"student_id_number": string
            }[]
                           },
"get_own_organisation_profile":
{ Args: { "p_organisation_id": string }; Returns: {
              "avatar_url": string,"created_at": string,"department": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"phone_number": string,"role": string,"student_id_number": string,"updated_at": string
            }[]
                           },
"has_active_organisation_membership":
{ Args: { "p_organisation_id": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_current_user_active_verified":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_organisation_admin":
{ Args: { "p_organisation_id": string }; Returns: boolean
                           },
"is_platform_owner":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_trusted_service_context":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_valid_issue_transition":
{ Args: { "p_from": Database["public"]['Enums']["issue_status"],"p_to": Database["public"]['Enums']["issue_status"] }; Returns: boolean
                           },
"list_organisation_members":
{ Args: { "p_organisation_id": string }; Returns: {
              "created_at": string,"department": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"role": string,"student_id_number": string,"updated_at": string
            }[]
                           },
"list_organisation_members_v2":
{ Args: { "p_organisation_id": string }; Returns: {
              "created_at": string,"department": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"membership_status": string,"role": string,"student_id_number": string,"updated_at": string
            }[]
                           },
"list_student_enrolment_tokens":
{ Args: { "p_organisation_id": string }; Returns: {
              "created_at": string,"email": string,"expires_at": string,"id": string,"max_uses": number,"revoked_at": string,"uses": number
            }[]
                           },
"list_tenant_admin_invitations":
{ Args: { "p_organisation_id": string }; Returns: {
              "accepted_at": string,"created_at": string,"email": string,"expires_at": string,"id": string,"status": string
            }[]
                           },
"lock_tenant_ai_actor":
{ Args: { "p_actor_id": string,"p_organisation_id": string }; Returns: boolean
                           },
"organisation_ai_enabled":
{ Args: { "p_organisation_id": string }; Returns: boolean
                           },
"owner_dashboard_stats":
{ Args: Record<PropertyKey, never>; Returns: {
              "active_organisations": number,"approved_applications": number,"pending_applications": number,"rejected_applications": number,"suspended_organisations": number,"total_issues": number,"total_memberships": number,"total_organisations": number
            }[]
                           },
"owner_decide_organisation_application":
{ Args: { "p_application_id": string,"p_approve": boolean,"p_reason"?: string,"p_token_hash"?: string,"p_verified"?: boolean }; Returns: {
              "invitation_id": string,"invite_email": string,"organisation_id": string
            }[]
                           },
"owner_list_organisation_applications":
{ Args: Record<PropertyKey, never>; Returns: {
              "applicant_email": string,"created_at": string,"first_invitation_id": string,"first_invitation_status": string,"id": string,"organisation_details": Json,"organisation_id": string,"proposed_admin_email": string,"status": string
            }[]
                           },
"owner_list_organisations":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"id": string,"issue_count": number,"membership_count": number,"name": string,"slug": string,"status": string
            }[]
                           },
"owner_recent_security_events":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"event": string,"organisation_id": string,"reason": string
            }[]
                           },
"owner_set_organisation_status":
{ Args: { "p_organisation_id": string,"p_reason": string,"p_status": string }; Returns: boolean
                           },
"read_tenant_ai_candidates":
{ Args: { "p_actor_id": string,"p_issue_id": string,"p_organisation_id": string }; Returns: {
              "building": string,"category": string,"description": string,"floor": string,"id": string,"room_or_area": string,"ticket_number": string,"title": string
            }[]
                           },
"refresh_admin_invitation_statuses":
{ Args: { "p_actor_id": string }; Returns: number
                           },
"replace_issue_attachment_references":
{ Args: { "p_issue_id": string,"p_new_photos": (string)[],"p_new_resolution": (string)[],"p_old_photos": (string)[],"p_old_resolution": (string)[],"p_organisation_id": string }; Returns: boolean
                           },
"request_student_membership":
{ Args: { "p_department": string,"p_slug": string,"p_student_id": string }; Returns: string
                           },
"reserve_organisation_ticket":
{ Args: { "p_organisation_id": string,"p_year": number }; Returns: string
                           },
"revoke_admin_invitation":
{ Args: { "p_actor_id": string,"p_invitation_id": string }; Returns: string
                           },
"revoke_student_enrolment_token":
{ Args: { "p_id": string,"p_organisation_id": string }; Returns: boolean
                           },
"revoke_tenant_admin_invitation":
{ Args: { "p_invitation_id": string,"p_organisation_id": string }; Returns: boolean
                           },
"rotate_tenant_admin_invitation":
{ Args: { "p_invitation_id": string,"p_organisation_id": string,"p_token_hash": string }; Returns: string
                           },
"submit_organisation_application":
{ Args: { "p_admin_email": string,"p_applicant_email": string,"p_details": Json,"p_name": string,"p_slug": string,"p_type": string }; Returns: string
                           },
"update_organisation_admin_settings":
{ Args: { "p_ai_enabled": boolean,"p_name": string,"p_organisation_id": string,"p_ticket_prefix": string }; Returns: undefined
                           },
"update_organisation_admin_settings_v2":
{ Args: { "p_ai_enabled": boolean,"p_name": string,"p_organisation_id": string,"p_student_registration_policy": string,"p_ticket_prefix": string }; Returns: undefined
                           },
"update_organisation_admin_settings_v3":
{ Args: { "p_ai_enabled": boolean,"p_extra"?: Json,"p_name": string,"p_organisation_id": string,"p_student_registration_policy": string,"p_ticket_prefix": string }; Returns: undefined
                           },
"update_organisation_membership":
{ Args: { "p_organisation_id": string,"p_role"?: string,"p_status"?: string,"p_user_id": string }; Returns: string
                           },
"update_own_organisation_profile":
{ Args: { "p_department": string,"p_full_name": string,"p_organisation_id": string,"p_phone_number": string,"p_student_id_number": string }; Returns: boolean
                           },
"update_tenant_issue":
{ Args: { "p_assigned_contact"?: string,"p_assignment_notes"?: string,"p_changes": Json,"p_comment"?: string,"p_is_internal"?: boolean,"p_issue_id": string,"p_organisation_id": string }; Returns: {
              "ai_status": string,
"ai_suggested_category": string | null,
"ai_suggested_department": string | null,
"ai_suggested_priority": Database["public"]['Enums']["issue_priority"] | null,
"ai_summary": string | null,
"assigned_department": string | null,
"assigned_to_name": string | null,
"building": string,
"category": string,
"coordinates": Json | null,
"created_at": string,
"description": string,
"floor": string,
"id": string,
"organisation_id": string,
"photo_urls": (string)[],
"priority": Database["public"]['Enums']["issue_priority"],
"reopened_at": string | null,
"reopened_reason": string | null,
"reporter_id": string,
"resolution_notes": string | null,
"resolution_photo_urls": (string)[],
"resolved_at": string | null,
"room_or_area": string,
"status": Database["public"]['Enums']["issue_status"],
"ticket_number": string,
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "issues"
        isOneToOne: true
        isSetofReturn: false
      } },
"write_tenant_ai_duplicate":
{ Args: { "p_actor_id": string,"p_confidence": number,"p_issue_id": string,"p_organisation_id": string,"p_primary_issue_id": string,"p_title": string }; Returns: boolean
                           },
"write_tenant_ai_result":
{ Args: { "p_actor_id": string,"p_issue_id": string,"p_organisation_id": string,"p_status": string,"p_suggestion": Json }; Returns: boolean
                           }
          }
          Enums: {
            "group_status": "PROPOSED"|"CONFIRMED"|"DISMISSED","issue_category": "ELECTRICAL"|"PLUMBING"|"NETWORK"|"CLASSROOM_EQUIPMENT"|"FURNITURE"|"SANITATION"|"WATER_SUPPLY"|"OTHER","issue_priority": "LOW"|"MEDIUM"|"HIGH"|"URGENT","issue_status": "REPORTED"|"ACKNOWLEDGED"|"ASSIGNED"|"IN_PROGRESS"|"RESOLVED"|"REJECTED"|"REOPENED"|"UNDER_REVIEW"|"APPROVED","notification_type": "STATUS_UPDATE"|"NEW_ASSIGNMENT"|"ISSUE_RESOLVED"|"REOPENED"|"SYSTEM","update_type": "STATUS_CHANGE"|"ASSIGNMENT"|"NOTE"|"REOPEN"|"RESOLUTION","user_role": "STUDENT"|"ADMIN"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "group_status": ["PROPOSED", "CONFIRMED", "DISMISSED"],"issue_category": ["ELECTRICAL", "PLUMBING", "NETWORK", "CLASSROOM_EQUIPMENT", "FURNITURE", "SANITATION", "WATER_SUPPLY", "OTHER"],"issue_priority": ["LOW", "MEDIUM", "HIGH", "URGENT"],"issue_status": ["REPORTED", "ACKNOWLEDGED", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "REJECTED", "REOPENED", "UNDER_REVIEW", "APPROVED"],"notification_type": ["STATUS_UPDATE", "NEW_ASSIGNMENT", "ISSUE_RESOLVED", "REOPENED", "SYSTEM"],"update_type": ["STATUS_CHANGE", "ASSIGNMENT", "NOTE", "REOPEN", "RESOLUTION"],"user_role": ["STUDENT", "ADMIN"]
          }
        }
} as const
