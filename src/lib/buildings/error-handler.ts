import "server-only";
import { apiError } from "@/lib/api/responses";
import { BuildingServiceError } from "./errors";

export function handleBuildingApiError(error: unknown, context: string): Response {
  if (error instanceof BuildingServiceError) {
    return apiError(error.code, error.message, error.status);
  }
  console.error(context, error);
  return apiError(
    "INTERNAL_SERVER_ERROR",
    "An unexpected error occurred",
    500
  );
}