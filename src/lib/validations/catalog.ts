import { z } from 'zod';

export const categoryCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{2,50}$/, 'Code must be 2-50 uppercase letters, digits, or underscores.'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  description: z.string().trim().max(400).nullable().optional(),
  default_department: z.string().trim().max(120).nullable().optional(),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().min(0).max(999).default(50),
});

export const categoryUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  default_department: z.string().trim().max(120).nullable().optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
});

export const locationCreateSchema = z.object({
  zone: z.string().trim().min(2, 'Zone is required.').max(100),
  building: z.string().trim().min(2, 'Building is required.').max(120),
  floor: z.string().trim().min(1, 'Floor is required.').max(60),
  room_or_area: z.string().trim().min(1, 'Room or area is required.').max(120),
  is_active: z.boolean().default(true),
});

export const locationUpdateSchema = z.object({
  zone: z.string().trim().min(2).max(100).optional(),
  building: z.string().trim().min(2).max(120).optional(),
  floor: z.string().trim().min(1).max(60).optional(),
  room_or_area: z.string().trim().min(1).max(120).optional(),
  is_active: z.boolean().optional(),
});

export const adminUserUpdateSchema = z.object({
  role: z.enum(['STUDENT', 'ADMIN']).optional(),
  is_active: z.boolean().optional(),
  department: z.string().trim().max(80).nullable().optional(),
});

export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
export type LocationCreateInput = z.infer<typeof locationCreateSchema>;
export type LocationUpdateInput = z.infer<typeof locationUpdateSchema>;
export type AdminUserUpdateInput = z.infer<typeof adminUserUpdateSchema>;
