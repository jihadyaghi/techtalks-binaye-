import "server-only";
import { apiError } from "@/lib/api/responses";
import { ApartmentServiceError } from "./errors";

function isDuplicateEntryError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ER_DUP_ENTRY"
  );
}
export function handleApartmentApiError(error: unknown, context: string): Response {
  if (error instanceof ApartmentServiceError) {
    return apiError(error.code, error.message, error.status);
  }
  if (isDuplicateEntryError(error)) {
    return apiError("DUPLICATE_APARTMENT_NUMBER", "This apartment number already exists in this building", 409);
  }
  console.error(context, error);
  return apiError("INTERNAL_SERVER_ERROR", "An unexpected error occurred", 500);
}