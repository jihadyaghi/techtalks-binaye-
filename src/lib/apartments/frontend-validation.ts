import { createApartmentSchema } from "./validation";

export type FieldErrors = Partial<
  Record<
    | "apartmentNumber"
    | "floorNumber"
    | "occupancyStatus"
    | "status",
    string
  >
>;

export function validateApartment(input: {
  apartmentNumber: string;
  floorNumber: string;
}) {
  const errors: FieldErrors = {};

  const floor = input.floorNumber.trim();

  const result = createApartmentSchema.safeParse({
    apartment_number: input.apartmentNumber.trim(),
    floor_number: floor === "" ? NaN : Number(floor),
  });

  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0];

      if (field === "apartment_number") {
        errors.apartmentNumber = issue.message;
      }

      if (field === "floor_number") {
        errors.floorNumber =
          floor === ""
            ? "Floor number is required."
            : issue.message;
      }
    }

    return {
      ok: false as const,
      errors,
    };
  }

  return {
    ok: true as const,
    value: {
      apartmentNumber: result.data.apartment_number,
      floorNumber: result.data.floor_number,
    },
  };
}