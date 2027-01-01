import { z } from 'zod';

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(50)
  .regex(
    /^[a-z0-9._-]+$/,
    'Username may contain only lowercase letters, numbers, dots, underscores, and hyphens'
  );

export const newPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters');

export const createUserSchema = z
  .object({
    username: usernameSchema,
    password: newPasswordSchema,
    role: z.enum(['admin', 'user']),
  })
  .strict();

export const updateUserSchema = z
  .object({
    username: usernameSchema.optional(),
    password: newPasswordSchema.optional(),
    role: z.enum(['admin', 'user']).optional(),
    status: z.enum(['active', 'inactive']).optional(),
    currentPassword: z.string().optional(),
  })
  .strict();

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
