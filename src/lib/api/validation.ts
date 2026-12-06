import { apiError } from "./responses";

interface ValidationIssue {
  path: readonly PropertyKey[];
  message: string;
}
export function validationError(message: string, issues: readonly ValidationIssue[]): Response {
  return apiError("VALIDATION_ERROR", message, 422,
    issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message,
    }))
  );
}