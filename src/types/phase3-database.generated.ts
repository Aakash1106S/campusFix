// Generated from the isolated Phase 3 Supabase schema; operational tables only.
import type { Database, Json } from './database.types';

export type GeneratedPhase3Tables = {
"issues": {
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
                };
"assignments": {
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
                };
"issue_updates": {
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
                };
"issue_groups": {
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
                };
"issue_group_members": {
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
                };
"notifications": {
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
                };
"categories": {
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
                };
"campus_locations": {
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
                };
"ticket_counters": {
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
                };
};
