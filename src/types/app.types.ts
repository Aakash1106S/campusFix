export type UserRole = 'STUDENT' | 'ADMIN';

export const STANDARD_CATEGORY_CODES = [
  'ELECTRICAL',
  'PLUMBING',
  'NETWORK',
  'CLASSROOM_EQUIPMENT',
  'FURNITURE',
  'SANITATION',
  'WATER_SUPPLY',
  'OTHER',
] as const;

export type StandardIssueCategory = (typeof STANDARD_CATEGORY_CODES)[number];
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

export interface AdminInvitation {
  id: string;
  email: string;
  full_name: string;
  invited_by: string;
  auth_user_id: string | null;
  status: AdminInvitationStatus;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  phone_number?: string | null;
  student_id_number?: string | null;
  department?: string | null;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
  membership_status?: string;
}

export interface CategoryRecord {
  id: string;
  organisation_id?: string | null;
  code: string;
  name: string;
  description?: string | null;
  default_department?: string | null;
  is_active: boolean;
  sort_order: number;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CampusLocation {
  id: string;
  organisation_id?: string | null;
  zone: string;
  building: string;
  floor: string;
  room_or_area: string;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface IssueItem {
  id: string;
  organisation_id?: string | null;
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
  coordinates?: { x: number; y: number } | null;
  photo_urls: string[];
  ai_suggested_category?: IssueCategory | null;
  ai_suggested_priority?: IssuePriority | null;
  ai_summary?: string | null;
  ai_suggested_department?: string | null;
  ai_status: 'PENDING' | 'COMPLETED' | 'UNAVAILABLE' | 'OVERRIDDEN';
  assigned_department?: string | null;
  assigned_to_name?: string | null;
  resolution_notes?: string | null;
  resolution_photo_urls: string[];
  resolved_at?: string | null;
  reopened_at?: string | null;
  reopened_reason?: string | null;
  created_at: string;
  updated_at: string;
  reporter?: (Pick<UserProfile, 'id' | 'full_name'> & Partial<UserProfile>) | null;
}

export interface IssueAssignment {
  id: string;
  organisation_id?: string | null;
  issue_id: string;
  department: string;
  assigned_person_name?: string | null;
  assigned_person_contact?: string | null;
  assigned_by: string;
  notes?: string | null;
  assigned_at: string;
}

export interface IssueUpdate {
  id: string;
  organisation_id?: string | null;
  issue_id: string;
  author_id: string | null;
  previous_status?: IssueStatus | null;
  new_status?: IssueStatus | null;
  update_type: UpdateType;
  comment?: string | null;
  is_internal: boolean;
  attachment_urls: string[];
  actor_context?: 'USER' | 'SYSTEM_SERVICE';
  created_at: string;
  author?: (Pick<UserProfile, 'id' | 'full_name'> & Partial<UserProfile>) | null;
}

export interface AppNotification {
  id: string;
  organisation_id?: string | null;
  user_id: string;
  issue_id?: string | null;
  title: string;
  message: string;
  type: NotificationType;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}
