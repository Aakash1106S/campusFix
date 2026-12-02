export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'STUDENT' | 'ADMIN';

export type IssueCategory = string;

export type IssuePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type IssueStatus =
  | 'REPORTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'ACKNOWLEDGED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'REJECTED'
  | 'REOPENED';

export type UpdateType =
  | 'STATUS_CHANGE'
  | 'ASSIGNMENT'
  | 'NOTE'
  | 'REOPEN'
  | 'RESOLUTION';

export type GroupStatus = 'PROPOSED' | 'CONFIRMED' | 'DISMISSED';

export type NotificationType =
  | 'STATUS_UPDATE'
  | 'NEW_ASSIGNMENT'
  | 'ISSUE_RESOLVED'
  | 'REOPENED'
  | 'SYSTEM';

export type Database = {
  public: {
    Tables: {
      ticket_counters: {
        Row: {
          year: number;
          current_val: number;
        };
        Insert: {
          year: number;
          current_val?: number;
        };
        Update: {
          year?: number;
          current_val?: number;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          role: UserRole;
          is_active: boolean;
          phone_number: string | null;
          student_id_number: string | null;
          department: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          role?: UserRole;
          is_active?: boolean;
          phone_number?: string | null;
          student_id_number?: string | null;
          department?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          role?: UserRole;
          is_active?: boolean;
          phone_number?: string | null;
          student_id_number?: string | null;
          department?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_id_fkey";
            columns: ["id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          }
        ];
      };
      issues: {
        Row: {
          id: string;
          ticket_number: string;
          reporter_id: string;
          title: string;
          description: string;
          category: IssueCategory;
          priority: IssuePriority;
          status: IssueStatus;
          building: string;
          floor: string;
          room_or_area: string;
          coordinates: Json | null;
          photo_urls: string[];
          ai_suggested_category: IssueCategory | null;
          ai_suggested_priority: IssuePriority | null;
          ai_summary: string | null;
          ai_suggested_department: string | null;
          ai_status: 'PENDING' | 'COMPLETED' | 'UNAVAILABLE' | 'OVERRIDDEN';
          assigned_department: string | null;
          assigned_to_name: string | null;
          resolution_notes: string | null;
          resolution_photo_urls: string[];
          resolved_at: string | null;
          reopened_at: string | null;
          reopened_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          ticket_number?: string;
          reporter_id: string;
          title: string;
          description: string;
          category: IssueCategory;
          priority?: IssuePriority;
          status?: IssueStatus;
          building: string;
          floor: string;
          room_or_area: string;
          coordinates?: Json | null;
          photo_urls?: string[];
          ai_suggested_category?: IssueCategory | null;
          ai_suggested_priority?: IssuePriority | null;
          ai_summary?: string | null;
          ai_suggested_department?: string | null;
          ai_status?: 'PENDING' | 'COMPLETED' | 'UNAVAILABLE' | 'OVERRIDDEN';
          assigned_department?: string | null;
          assigned_to_name?: string | null;
          resolution_notes?: string | null;
          resolution_photo_urls?: string[];
          resolved_at?: string | null;
          reopened_at?: string | null;
          reopened_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          ticket_number?: string;
          reporter_id?: string;
          title?: string;
          description?: string;
          category?: IssueCategory;
          priority?: IssuePriority;
          status?: IssueStatus;
          building?: string;
          floor?: string;
          room_or_area?: string;
          coordinates?: Json | null;
          photo_urls?: string[];
          ai_suggested_category?: IssueCategory | null;
          ai_suggested_priority?: IssuePriority | null;
          ai_summary?: string | null;
          ai_suggested_department?: string | null;
          ai_status?: 'PENDING' | 'COMPLETED' | 'UNAVAILABLE' | 'OVERRIDDEN';
          assigned_department?: string | null;
          assigned_to_name?: string | null;
          resolution_notes?: string | null;
          resolution_photo_urls?: string[];
          resolved_at?: string | null;
          reopened_at?: string | null;
          reopened_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "issues_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      assignments: {
        Row: {
          id: string;
          issue_id: string;
          department: string;
          assigned_person_name: string | null;
          assigned_person_contact: string | null;
          assigned_by: string;
          notes: string | null;
          assigned_at: string;
        };
        Insert: {
          id?: string;
          issue_id: string;
          department: string;
          assigned_person_name?: string | null;
          assigned_person_contact?: string | null;
          assigned_by: string;
          notes?: string | null;
          assigned_at?: string;
        };
        Update: {
          id?: string;
          issue_id?: string;
          department?: string;
          assigned_person_name?: string | null;
          assigned_person_contact?: string | null;
          assigned_by?: string;
          notes?: string | null;
          assigned_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assignments_issue_id_fkey";
            columns: ["issue_id"];
            isOneToOne: false;
            referencedRelation: "issues";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      issue_updates: {
        Row: {
          id: string;
          issue_id: string;
          author_id: string | null;
          previous_status: IssueStatus | null;
          new_status: IssueStatus | null;
          update_type: UpdateType;
          comment: string | null;
          is_internal: boolean;
          attachment_urls: string[];
          actor_context: 'USER' | 'SYSTEM_SERVICE';
          created_at: string;
        };
        Insert: {
          id?: string;
          issue_id: string;
          author_id?: string | null;
          previous_status?: IssueStatus | null;
          new_status?: IssueStatus | null;
          update_type: UpdateType;
          comment?: string | null;
          is_internal?: boolean;
          attachment_urls?: string[];
          actor_context?: 'USER' | 'SYSTEM_SERVICE';
          created_at?: string;
        };
        Update: {
          id?: string;
          issue_id?: string;
          author_id?: string | null;
          previous_status?: IssueStatus | null;
          new_status?: IssueStatus | null;
          update_type?: UpdateType;
          comment?: string | null;
          is_internal?: boolean;
          attachment_urls?: string[];
          actor_context?: 'USER' | 'SYSTEM_SERVICE';
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "issue_updates_issue_id_fkey";
            columns: ["issue_id"];
            isOneToOne: false;
            referencedRelation: "issues";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "issue_updates_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      issue_groups: {
        Row: {
          id: string;
          primary_issue_id: string;
          group_title: string;
          ai_confidence_score: number | null;
          status: GroupStatus;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          primary_issue_id: string;
          group_title: string;
          ai_confidence_score?: number | null;
          status?: GroupStatus;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          primary_issue_id?: string;
          group_title?: string;
          ai_confidence_score?: number | null;
          status?: GroupStatus;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "issue_groups_primary_issue_id_fkey";
            columns: ["primary_issue_id"];
            isOneToOne: false;
            referencedRelation: "issues";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "issue_groups_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      issue_group_members: {
        Row: {
          id: string;
          group_id: string;
          issue_id: string;
          added_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          issue_id: string;
          added_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          issue_id?: string;
          added_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "issue_group_members_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "issue_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "issue_group_members_issue_id_fkey";
            columns: ["issue_id"];
            isOneToOne: false;
            referencedRelation: "issues";
            referencedColumns: ["id"];
          }
        ];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          issue_id: string | null;
          title: string;
          message: string;
          type: NotificationType;
          is_read: boolean;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          issue_id?: string | null;
          title: string;
          message: string;
          type?: NotificationType;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          issue_id?: string | null;
          title?: string;
          message?: string;
          type?: NotificationType;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_issue_id_fkey";
            columns: ["issue_id"];
            isOneToOne: false;
            referencedRelation: "issues";
            referencedColumns: ["id"];
          }
        ];
      };
      categories: {
        Row: {
          id: string;
          code: string;
          name: string;
          description: string | null;
          default_department: string | null;
          is_active: boolean;
          sort_order: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          description?: string | null;
          default_department?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          description?: string | null;
          default_department?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      campus_locations: {
        Row: {
          id: string;
          zone: string;
          building: string;
          floor: string;
          room_or_area: string;
          is_active: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          zone: string;
          building: string;
          floor: string;
          room_or_area: string;
          is_active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          zone?: string;
          building?: string;
          floor?: string;
          room_or_area?: string;
          is_active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      consume_api_rate_limit: {
        Args: { p_action: string };
        Returns: boolean;
      };
      add_issue_note: {
        Args: { p_issue_id: string; p_comment: string; p_is_internal?: boolean };
        Returns: Database['public']['Tables']['issue_updates']['Row'];
      };
      generate_ticket_number: {
        Args: Record<PropertyKey, never>;
        Returns: unknown;
      };
    };
    Enums: {
      user_role: UserRole;
      issue_category: IssueCategory;
      issue_priority: IssuePriority;
      issue_status: IssueStatus;
      update_type: UpdateType;
      group_status: GroupStatus;
      notification_type: NotificationType;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
