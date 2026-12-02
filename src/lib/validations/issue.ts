import { z } from 'zod';

export const ISSUE_STATUS_VALUES = [
  'REPORTED',
  'UNDER_REVIEW',
  'APPROVED',
  'ACKNOWLEDGED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
  'REOPENED',
] as const;

export const ISSUE_PRIORITY_VALUES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

export const issueSubmissionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters.')
    .max(200, 'Title must be under 200 characters.'),
  description: z
    .string()
    .trim()
    .min(10, 'Please describe the problem in at least 10 characters.')
    .max(3000, 'Description is too long.'),
  category: z
    .string()
    .trim()
    .min(2, 'Please select a category.')
    .max(50, 'Invalid category code.'),
  priority: z.enum(ISSUE_PRIORITY_VALUES).default('MEDIUM'),
  building: z.string().trim().min(2, 'Please select or enter a building.').max(120),
  floor: z.string().trim().min(1, 'Please select or enter a floor.').max(60),
  room_or_area: z.string().trim().min(1, 'Please specify the room or area.').max(120),
  photo_urls: z.array(z.string().min(1)).max(3, 'Maximum 3 photos allowed.').default([]),
});

export const adminIssueUpdateSchema = z.object({
  status: z.enum(ISSUE_STATUS_VALUES).optional(),
  priority: z.enum(ISSUE_PRIORITY_VALUES).optional(),
  category: z.string().trim().min(2).max(50).optional(),
  assigned_department: z.string().trim().max(120).nullable().optional(),
  assigned_to_name: z.string().trim().max(120).nullable().optional(),
  assigned_person_contact: z.string().trim().max(80).nullable().optional(),
  assignment_notes: z.string().trim().max(1000).nullable().optional(),
  resolution_notes: z.string().trim().max(2000).nullable().optional(),
  resolution_photo_urls: z.array(z.string().min(1)).max(5).optional(),
  comment: z.string().trim().max(2000).optional(),
  is_internal: z.boolean().default(false),
  ai_override: z.boolean().optional(),
});

export const reopenIssueSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a reason of at least 5 characters.')
    .max(1000, 'Reopen reason must be under 1000 characters.'),
});

export const signedUrlRequestSchema = z.object({
  action: z.enum(['upload', 'view']),
  issueId: z.string().uuid('Invalid issue identifier.'),
  fileName: z.string().min(1).max(200).optional(),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  path: z.string().min(1).max(400).optional(),
});

export type IssueSubmissionInput = z.infer<typeof issueSubmissionSchema>;
export type AdminIssueUpdateInput = z.infer<typeof adminIssueUpdateSchema>;
export type ReopenIssueInput = z.infer<typeof reopenIssueSchema>;
