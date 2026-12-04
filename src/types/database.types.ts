import type { GeneratedTenantTables } from './tenant-database.generated';
import type { GeneratedPhase3Tables } from './phase3-database.generated';
import type { Database as FinalGeneratedDatabase } from './database.final21.generated';
import type { Database as InvitationGeneratedDatabase } from './database.final21.invitation.generated';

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

export type AdminInvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';

type LegacyDatabase = {
  public: {
    Tables: {
      organisation_ticket_counters: {
        Row: { organisation_id: string; year: number; current_val: number };
        Insert: { organisation_id: string; year: number; current_val?: number };
        Update: { organisation_id?: string; year?: number; current_val?: number };
        Relationships: [{
          foreignKeyName: 'organisation_ticket_counters_organisation_id_fkey';
          columns: ['organisation_id'];
          isOneToOne: false;
          referencedRelation: 'organisations';
          referencedColumns: ['id'];
        }];
      };
      organisations: GeneratedTenantTables['organisations'];
      organisation_memberships: GeneratedTenantTables['organisation_memberships'];
      platform_owners: GeneratedTenantTables['platform_owners'];
      organisation_settings: GeneratedTenantTables['organisation_settings'];
      organisation_applications: GeneratedTenantTables['organisation_applications'];
      // The owner-invited variant has a nullable membership inviter and two
      // additional columns; keep this shape aligned with the final schema.
      organisation_admin_invitations: FinalGeneratedDatabase['public']['Tables']['organisation_admin_invitations'];
      organisation_membership_audit: GeneratedTenantTables['organisation_membership_audit'];
      organisation_settings_audit: GeneratedTenantTables['organisation_settings_audit'];
      student_membership_request_limits: GeneratedTenantTables['student_membership_request_limits'];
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
      // The retired optional legacy table exists only on the invitation variant.
      admin_invitations: InvitationGeneratedDatabase['public']['Tables']['admin_invitations'];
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
      create_student_enrolment_token: { Args: { p_organisation_id: string; p_email: string | null; p_max_uses: number }; Returns: { id: string; token: string }[] };
      list_student_enrolment_tokens: { Args: { p_organisation_id: string }; Returns: { id: string; email: string | null; max_uses: number; uses: number; created_at: string; expires_at: string; revoked_at: string | null }[] };
      revoke_student_enrolment_token: { Args: { p_organisation_id: string; p_id: string }; Returns: boolean };
      accept_student_enrolment_token: { Args: { p_token: string; p_student_id: string | null; p_department: string | null }; Returns: string };
      authorize_tenant_ai_request: { Args: { p_organisation_id: string; p_issue_id: string; p_actor_id: string }; Returns: boolean };
      read_tenant_ai_candidates: { Args: { p_organisation_id: string; p_issue_id: string; p_actor_id: string }; Returns: { id: string; ticket_number: string; title: string; description: string; building: string; floor: string; room_or_area: string; category: string }[] };
      write_tenant_ai_result: { Args: { p_organisation_id: string; p_issue_id: string; p_actor_id: string; p_status: string; p_suggestion: Json }; Returns: boolean };
      write_tenant_ai_duplicate: { Args: { p_organisation_id: string; p_issue_id: string; p_actor_id: string; p_primary_issue_id: string; p_title: string; p_confidence: number }; Returns: boolean };
      get_organisation_member_details: { Args: { p_organisation_id: string; p_user_id: string }; Returns: { student_id_number: string | null; department: string | null }[] };
      get_own_organisation_profile: { Args: { p_organisation_id: string }; Returns: { id: string; email: string; full_name: string; role: string; is_active: boolean; phone_number: string | null; student_id_number: string | null; department: string | null; avatar_url: string | null; created_at: string; updated_at: string }[] };
      update_own_organisation_profile: { Args: { p_organisation_id: string; p_full_name: string; p_phone_number: string | null; p_student_id_number: string | null; p_department: string | null }; Returns: boolean };
      owner_dashboard_stats: { Args: Record<PropertyKey, never>; Returns: { total_organisations: number; active_organisations: number; suspended_organisations: number; pending_applications: number; approved_applications: number; rejected_applications: number; total_memberships: number; total_issues: number }[] };
      owner_recent_security_events: { Args: Record<PropertyKey, never>; Returns: { event: string; reason: string | null; created_at: string; organisation_id: string | null }[] };
      owner_list_organisations: { Args: Record<PropertyKey, never>; Returns: { id: string; name: string; slug: string; status: string; created_at: string; membership_count: number; issue_count: number }[] };
      owner_set_organisation_status: { Args: { p_organisation_id: string; p_status: string; p_reason: string }; Returns: boolean };
      submit_organisation_application: { Args: { p_name: string; p_slug: string; p_type: string; p_applicant_email: string; p_admin_email: string; p_details: Json }; Returns: string };
      owner_list_organisation_applications: { Args: Record<PropertyKey, never>; Returns: { id: string; organisation_details: Json; applicant_email: string; proposed_admin_email: string; status: string; created_at: string; organisation_id: string | null; first_invitation_id: string | null; first_invitation_status: string | null }[] };
      owner_invite_first_admin: {
        Args: {
          p_organisation_id: string;
          p_email: string;
          p_token_hash: string;
          p_verified: boolean;
        };
        Returns: string;
      };
      owner_decide_organisation_application: { Args: { p_application_id: string; p_approve: boolean; p_token_hash?: string | null; p_reason?: string | null; p_verified?: boolean }; Returns: { organisation_id: string | null; invitation_id: string | null; invite_email: string | null }[] };
      accept_organisation_admin_invitation: { Args: { p_token: string }; Returns: string };
      create_tenant_admin_invitation: { Args: { p_organisation_id: string; p_email: string; p_token_hash: string }; Returns: string };
      list_tenant_admin_invitations: { Args: { p_organisation_id: string }; Returns: { id: string; email: string; status: string; created_at: string; expires_at: string; accepted_at: string | null }[] };
      revoke_tenant_admin_invitation: { Args: { p_organisation_id: string; p_invitation_id: string }; Returns: boolean };
      rotate_tenant_admin_invitation: { Args: { p_organisation_id: string; p_invitation_id: string; p_token_hash: string }; Returns: string | null };
      request_student_membership: { Args: { p_slug: string; p_student_id: string | null; p_department: string | null }; Returns: string };
      list_organisation_members_v2: {
        Args: { p_organisation_id: string };
        Returns: { id: string; email: string; full_name: string; role: string; is_active: boolean; department: string | null; student_id_number: string | null; created_at: string; updated_at: string; membership_status: string }[];
      };
      get_organisation_admin_settings_v2: {
        Args: { p_organisation_id: string };
        Returns: { name: string; ticket_prefix: string; ai_enabled: boolean; student_registration_policy: string }[];
      };
      get_organisation_admin_settings_v3: {
        Args: { p_organisation_id: string };
        Returns: { name: string; ticket_prefix: string; ai_enabled: boolean; student_registration_policy: string; contact_email: string | null; contact_phone: string | null; notify_status_updates: boolean; notify_assignment_updates: boolean }[];
      };
      get_organisation_contact: {
        Args: { p_organisation_id: string };
        Returns: { contact_email: string | null; contact_phone: string | null }[];
      };
      update_organisation_admin_settings_v3: {
        Args: { p_organisation_id: string; p_name: string; p_ticket_prefix: string; p_ai_enabled: boolean; p_student_registration_policy: string; p_extra?: Json };
        Returns: undefined;
      };
      update_organisation_admin_settings_v2: {
        Args: { p_organisation_id: string; p_name: string; p_ticket_prefix: string; p_ai_enabled: boolean; p_student_registration_policy: string };
        Returns: undefined;
      };
      get_organisation_admin_settings: {
        Args: { p_organisation_id: string };
        Returns: { name: string; ticket_prefix: string; ai_enabled: boolean }[];
      };
      update_organisation_admin_settings: {
        Args: { p_organisation_id: string; p_name: string; p_ticket_prefix: string; p_ai_enabled: boolean };
        Returns: undefined;
      };
      organisation_ai_enabled: {
        Args: { p_organisation_id: string };
        Returns: boolean;
      };
      list_organisation_members: {
        Args: { p_organisation_id: string };
        Returns: { id: string; email: string; full_name: string; role: string; is_active: boolean; department: string | null; student_id_number: string | null; created_at: string; updated_at: string }[];
      };
      update_organisation_membership: {
        Args: { p_organisation_id: string; p_user_id: string; p_role?: string | null; p_status?: string | null };
        Returns: string;
      };
      update_tenant_issue: {
        Args: { p_issue_id: string; p_organisation_id: string; p_changes: Json; p_comment?: string | null; p_is_internal?: boolean; p_assigned_contact?: string | null; p_assignment_notes?: string | null };
        Returns: LegacyDatabase['public']['Tables']['issues']['Row'] & { organisation_id: string };
      };
      reserve_organisation_ticket: {
        Args: { p_organisation_id: string; p_year: number };
        Returns: string;
      };
      is_platform_owner: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      current_user_organisations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          membership_role: string;
          membership_status: string;
          organisation_id: string;
          organisation_name: string;
          organisation_status: string;
          slug: string;
        }[];
      };
      has_active_organisation_membership: {
        Args: { p_organisation_id: string };
        Returns: boolean;
      };
      is_organisation_admin: {
        Args: { p_organisation_id: string };
        Returns: boolean;
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      create_admin_invitation: {
        Args: {
          p_email: string;
          p_full_name: string;
          p_invited_by: string;
          p_token_hash: string;
        };
        Returns: string;
      };
      attach_admin_invitation_user: {
        Args: {
          p_invitation_id: string;
          p_invited_by: string;
          p_auth_user_id: string;
        };
        Returns: boolean;
      };
      refresh_admin_invitation_statuses: {
        Args: { p_actor_id: string };
        Returns: number;
      };
      revoke_admin_invitation: {
        Args: { p_invitation_id: string; p_actor_id: string };
        Returns: string;
      };
      accept_admin_invitation: {
        Args: { p_token_hash: string; p_auth_user_id: string };
        Returns: string;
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

type Phase3Table<K extends keyof GeneratedPhase3Tables & keyof LegacyDatabase['public']['Tables']> =
  Omit<LegacyDatabase['public']['Tables'][K], 'Row' | 'Insert' | 'Update' | 'Relationships'> & {
    Row: LegacyDatabase['public']['Tables'][K]['Row'] & Pick<GeneratedPhase3Tables[K]['Row'], 'organisation_id'>;
    Insert: LegacyDatabase['public']['Tables'][K]['Insert'] & Pick<GeneratedPhase3Tables[K]['Insert'], 'organisation_id'>;
    Update: LegacyDatabase['public']['Tables'][K]['Update'] & Pick<GeneratedPhase3Tables[K]['Update'], 'organisation_id'>;
    Relationships: GeneratedPhase3Tables[K]['Relationships'];
  };

export type Database = Omit<LegacyDatabase, 'public'> & {
  // Some RPC TABLE results can contain NULL even though PostgreSQL's generated
  // function signature does not express that. The compatibility RPC types
  // intentionally retain those nullable return values and nullable arguments.
  public: Omit<LegacyDatabase['public'], 'Tables' | 'Functions'> & {
    Functions: LegacyDatabase['public']['Functions'] & Omit<FinalGeneratedDatabase['public']['Functions'], keyof LegacyDatabase['public']['Functions']> & Omit<InvitationGeneratedDatabase['public']['Functions'], keyof LegacyDatabase['public']['Functions'] | keyof FinalGeneratedDatabase['public']['Functions']>;
    Tables: Omit<FinalGeneratedDatabase['public']['Tables'], keyof LegacyDatabase['public']['Tables']> & Omit<LegacyDatabase['public']['Tables'], keyof GeneratedPhase3Tables> & {
      [K in keyof GeneratedPhase3Tables & keyof LegacyDatabase['public']['Tables']]: Phase3Table<K>;
    };
  };
};
