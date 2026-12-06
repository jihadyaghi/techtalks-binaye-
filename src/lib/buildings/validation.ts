import { z } from "zod";

export const createBuildingRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Building name is required")
      .max(200),
    city: z
      .string()
      .trim()
      .min(1, "City is required")
      .max(100),
    area: z
      .string()
      .trim()
      .min(1, "Area is required")
      .max(150),
    street: z
      .string()
      .trim()
      .min(1, "Street is required")
      .max(200),
    building_number: z
      .string()
      .trim()
      .max(50)
      .nullish()
      .transform((value) => value || null),
    number_of_floors: z
      .number()
      .int()
      .min(1)
      .max(65535)
      .nullish()
      .transform((value) => value ?? null),
    description: z
      .string()
      .trim()
      .max(2000)
      .nullish()
      .transform((value) => value || null),
  })
  .strict();

export const rejectBuildingRequestSchema = z
  .object({
    rejection_reason: z
      .string()
      .trim()
      .min(1, "Rejection reason is required")
      .max(2000),
  })
  .strict();
export const buildingRequestIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,19}$/, "Invalid request ID")
  .refine(
    (value) =>
      /^[1-9][0-9]{0,19}$/.test(value) &&
      BigInt(value) <= BigInt("18446744073709551615"),
    "Invalid request ID"
  );
export const buildingRequestFilterSchema = z.enum([
  "ALL",
  "PENDING",
  "APPROVED",
  "REJECTED",
]);
export const approveBuildingRequestSchema = z
  .object({
    confirm_duplicates: z.boolean().default(false),
    duplicate_review_reason: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .optional(),
    duplicate_review_token: z
      .string()
      .regex(
        /^[a-f0-9]{64}$/,
        "Invalid duplicate review token"
      ),
  })
  .strict()
  .refine(
    (data) => !data.confirm_duplicates || !!data.duplicate_review_reason,
    {
      message: "Duplicate review reason is required",
      path: ["duplicate_review_reason"],
    }
  );