import { z } from 'zod';
import { ISSUE_PRIORITY_VALUES } from '@/lib/validations/issue';

export const GeminiTriageResponseSchema = z.object({
  suggested_category: z.string().min(2).max(50),
  suggested_priority: z.enum(ISSUE_PRIORITY_VALUES),
  executive_summary: z.string().min(5).max(240),
  suggested_department: z.string().min(2).max(120),
  reasoning: z.string().max(350),
});

export type GeminiTriageResponse = z.infer<typeof GeminiTriageResponseSchema>;

export const GeminiDuplicateCandidateSchema = z.object({
  is_duplicate: z.boolean(),
  confidence_score: z.number().min(0).max(100),
  primary_issue_id: z.string().uuid().nullable(),
  group_title: z.string().max(150).nullable(),
  reason: z.string().max(300),
});

export type GeminiDuplicateCandidate = z.infer<typeof GeminiDuplicateCandidateSchema>;
