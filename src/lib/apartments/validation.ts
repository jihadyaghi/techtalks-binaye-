import { z } from "zod";
const apartmentNumberSchema = z
  .string()
  .trim()
  .min(1, "Apartment number is required")
  .max(50, "Apartment number must not exceed 50 characters")
  .regex(
    /^[\p{L}\p{N}_-]+$/u,
    "Apartment number contains invalid characters"
  );
const floorNumberSchema = z
  .number()
  .int("Floor number must be an integer")
  .min(-32768, "Floor number is too low")
  .max(32767, "Floor number is too high");
export const createApartmentSchema = z
  .object({
    apartment_number: apartmentNumberSchema,
    floor_number: floorNumberSchema,
  })
  .strict();
export const updateApartmentSchema = z
  .object({
    apartment_number: apartmentNumberSchema.optional(),
    floor_number: floorNumberSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.apartment_number !== undefined ||
      data.floor_number !== undefined,
    {
      message: "At least one field must be provided",
    }
  );
const unsignedBigIntIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,19}$/, "Invalid ID")
  .refine(
    (value) =>
      /^[1-9][0-9]{0,19}$/.test(value) &&
      BigInt(value) <= BigInt("18446744073709551615"),
    "Invalid ID"
  );
export const buildingIdSchema = unsignedBigIntIdSchema;
export const apartmentIdSchema = unsignedBigIntIdSchema;