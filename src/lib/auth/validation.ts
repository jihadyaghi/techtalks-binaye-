import { z } from "zod";

// Same rules as the login/signup forms (src/app/components/AuthLayout.tsx).
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(255)
  .pipe(z.email({ error: "Enter a valid email." }));

export const passwordSchema = z
  .string()
  .min(8, { error: "Password must be at least 8 characters." })
  // bcrypt only uses the first 72 bytes of a password, and letters outside English take more than one.
  .refine((value) => new TextEncoder().encode(value).length <= 72, { error: "Password is too long (at most 72 bytes)." });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(72),
});

export const signupSchema = z.object({
  name: z.string().trim().min(1, { error: "Full name is required." }).max(150),
  email: emailSchema,
  password: passwordSchema,
});
