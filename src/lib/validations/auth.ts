import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export const administratorInviteSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100),
  email: z.string().trim().email('Please enter a valid email address.'),
});

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name must be under 100 characters.'),
    email: z.string().trim().email('Please enter a valid email address.'),
    phoneNumber: z
      .string()
      .trim()
      .max(20, 'Phone number must be under 20 characters.')
      .optional()
      .or(z.literal('')),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(72, 'Password must be under 72 characters.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const profileUpdateSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name must be under 100 characters.'),
  phone_number: z
    .string()
    .trim()
    .max(20, 'Phone number must be under 20 characters.')
    .nullable()
    .optional(),
  student_id_number: z
    .string()
    .trim()
    .max(80, 'Student ID must be under 80 characters.')
    .nullable()
    .optional(),
  department: z
    .string()
    .trim()
    .max(120, 'Department / cohort must be under 120 characters.')
    .nullable()
    .optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type AdministratorInviteInput = z.infer<typeof administratorInviteSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
