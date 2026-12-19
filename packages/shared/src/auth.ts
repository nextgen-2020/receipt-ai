import { z } from 'zod';

/** Trimmed and lowercased, so " A@x.com" and "a@x.com" are the same account. */
export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254));

/** Length is what makes a password strong; a max stops huge inputs from slowing down hashing. */
export const PasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const RegisterRequestSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

/** No length rules on login: just check what was typed against the stored hash. */
export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(128),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const PublicUserSchema = z.object({
  id: z.uuid(),
  email: z.email(),
});
export type PublicUser = z.infer<typeof PublicUserSchema>;

/** Returned by register and login. The app sends `token` as `Authorization: Bearer <token>`. */
export const AuthResponseSchema = z.object({
  token: z.string(),
  user: PublicUserSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;
