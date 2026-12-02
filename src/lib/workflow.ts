import type { IssuePriority, IssueStatus } from '@/types/app.types';

export const STATUS_DISPLAY_LABELS: Record<IssueStatus, string> = {
  REPORTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  APPROVED: 'Approved',
  ACKNOWLEDGED: 'Approved',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress',
  RESOLVED: 'Resolved',
  REJECTED: 'Rejected',
  REOPENED: 'Reopened',
};

export const PRIORITY_DISPLAY_LABELS: Record<IssuePriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

/**
 * Validated administrative lifecycle transitions:
 * SUBMITTED (REPORTED) -> UNDER_REVIEW -> APPROVED -> ASSIGNED -> IN_PROGRESS -> RESOLVED
 * Plus REJECTED (with reason) and REOPENED (student or admin).
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<IssueStatus, readonly IssueStatus[]> = {
  REPORTED: ['UNDER_REVIEW', 'APPROVED', 'ACKNOWLEDGED', 'ASSIGNED', 'REJECTED'],
  UNDER_REVIEW: ['APPROVED', 'ACKNOWLEDGED', 'ASSIGNED', 'REJECTED'],
  APPROVED: ['ASSIGNED', 'IN_PROGRESS', 'REJECTED'],
  ACKNOWLEDGED: ['ASSIGNED', 'IN_PROGRESS', 'REJECTED'],
  ASSIGNED: ['IN_PROGRESS', 'RESOLVED', 'REJECTED'],
  IN_PROGRESS: ['RESOLVED', 'ASSIGNED', 'REJECTED'],
  RESOLVED: ['REOPENED'],
  REOPENED: ['UNDER_REVIEW', 'APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'],
  REJECTED: ['UNDER_REVIEW'],
};

export function isValidStatusTransition(from: IssueStatus, to: IssueStatus): boolean {
  if (from === to) return true;
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export const REOPEN_WINDOW_DAYS = 7;

export function isReopenEligible(status: IssueStatus, resolvedAt?: string | null): boolean {
  if (status !== 'RESOLVED' || !resolvedAt) return false;
  const resolvedMs = new Date(resolvedAt).getTime();
  if (Number.isNaN(resolvedMs)) return false;
  const elapsedDays = (Date.now() - resolvedMs) / (1000 * 60 * 60 * 24);
  return elapsedDays <= REOPEN_WINDOW_DAYS;
}

export const WORKFLOW_STEPPER_STAGES: { status: IssueStatus; label: string }[] = [
  { status: 'REPORTED', label: 'Submitted' },
  { status: 'UNDER_REVIEW', label: 'Under Review' },
  { status: 'APPROVED', label: 'Approved' },
  { status: 'ASSIGNED', label: 'Assigned' },
  { status: 'IN_PROGRESS', label: 'In Progress' },
  { status: 'RESOLVED', label: 'Resolved' },
];

export function getWorkflowStageIndex(status: IssueStatus): number {
  if (status === 'ACKNOWLEDGED') return 2;
  if (status === 'REOPENED') return 1;
  const idx = WORKFLOW_STEPPER_STAGES.findIndex((s) => s.status === status);
  return idx === -1 ? 0 : idx;
}

export const MAINTENANCE_DEPARTMENTS = [
  'Electrical Maintenance',
  'Plumbing & Sanitary Works',
  'Campus IT & Networking',
  'Audio-Visual & Classroom Tech',
  'Carpentry & Fixtures',
  'Campus Housekeeping & Sanitation',
  'Water & Utilities Unit',
  'HVAC & Cooling Services',
  'General Facilities Maintenance',
] as const;

export const QUICK_SYMPTOMS = [
  { label: 'Leaking pipe / faucet', category: 'PLUMBING', title: 'Water leakage reported in restroom/utility area' },
  { label: 'Wi-Fi / Ethernet down', category: 'NETWORK', title: 'Campus network connectivity drop in workspace' },
  { label: 'Projector / display issue', category: 'CLASSROOM_EQUIPMENT', title: 'Projector or smart display not functioning' },
  { label: 'Power / light fault', category: 'ELECTRICAL', title: 'Electrical switchboard or lighting malfunction' },
  { label: 'Broken desk / chair', category: 'FURNITURE', title: 'Damaged classroom desk or seating fixture' },
  { label: 'Water cooler fault', category: 'WATER_SUPPLY', title: 'Drinking water dispenser not working or low flow' },
] as const;
