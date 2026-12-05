// Apartment form/API validation. Pure functions, used by both the form (instant feedback)
// and the API (the real check). The database constraints are the last line of defence.
import {
  APARTMENT_NUMBER_MAX_LENGTH,
  FINANCIAL_STATUSES,
  FLOOR_MAX,
  FLOOR_MIN,
  OCCUPANCY_STATUSES,
  type FinancialStatus,
  type OccupancyStatus,
} from "./constants";

export type ApartmentInput = {
  apartmentNumber: string;
  floorNumber: number | null;
  occupancyStatus: OccupancyStatus;
  status: FinancialStatus;
};

export type FieldErrors = Partial<Record<keyof ApartmentInput, string>>;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

const NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ._\-/]*$/;

function checkApartmentNumber(value: unknown): { value?: string; error?: string } {
  if (typeof value !== "string") return { error: "Apartment number is required." };
  const trimmed = value.trim();
  if (!trimmed) return { error: "Apartment number is required." };
  if (trimmed.length > APARTMENT_NUMBER_MAX_LENGTH) {
    return { error: `Apartment number can be at most ${APARTMENT_NUMBER_MAX_LENGTH} characters.` };
  }
  if (!NUMBER_PATTERN.test(trimmed)) {
    return { error: "Use letters, numbers, spaces, dots, dashes or slashes only." };
  }
  return { value: trimmed };
}

function checkFloor(value: unknown): { value?: number | null; error?: string } {
  if (value === null || value === undefined || value === "") return { value: null };
  const n = typeof value === "number" ? value : typeof value === "string" && /^-?\d+$/.test(value.trim()) ? Number(value) : NaN;
  if (!Number.isInteger(n)) return { error: "Floor must be a whole number (0 = ground floor, negative = basement)." };
  if (n < FLOOR_MIN || n > FLOOR_MAX) return { error: `Floor must be between ${FLOOR_MIN} and ${FLOOR_MAX}.` };
  return { value: n };
}

/**
 * Validates apartment fields.
 * partial = true (edit): only fields present in the input are checked and returned.
 */
export function validateApartment(body: unknown, partial: true): ValidationResult<Partial<ApartmentInput>>;
export function validateApartment(body: unknown, partial?: false): ValidationResult<ApartmentInput>;
export function validateApartment(body: unknown, partial = false): ValidationResult<Partial<ApartmentInput>> {
  const b = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const errors: FieldErrors = {};
  const value: Partial<ApartmentInput> = {};

  if (!partial || "apartmentNumber" in b) {
    const r = checkApartmentNumber(b.apartmentNumber);
    if (r.error) errors.apartmentNumber = r.error;
    else value.apartmentNumber = r.value;
  }

  if (!partial || "floorNumber" in b) {
    const r = checkFloor(b.floorNumber);
    if (r.error) errors.floorNumber = r.error;
    else value.floorNumber = r.value ?? null;
  }

  if (!partial || "occupancyStatus" in b) {
    const v = b.occupancyStatus ?? (partial ? undefined : "VACANT");
    if (!OCCUPANCY_STATUSES.includes(v as OccupancyStatus)) errors.occupancyStatus = "Choose an occupancy status.";
    else value.occupancyStatus = v as OccupancyStatus;
  }

  if (!partial || "status" in b) {
    const v = b.status ?? (partial ? undefined : "ACTIVE");
    if (!FINANCIAL_STATUSES.includes(v as FinancialStatus)) errors.status = "Choose a financial status.";
    else value.status = v as FinancialStatus;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value };
}
