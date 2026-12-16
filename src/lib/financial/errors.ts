import "server-only";
import { HttpError } from "@/lib/http";

export class FinancialError extends HttpError {
  constructor(status: number,message: string,code: string,details?: unknown,fieldErrors?: Record<string, string>) {
    super(status, message, code, details, fieldErrors);
    this.name = "FinancialError";
  }
}
export const unauthorized = (message = "Authentication is required.") =>
  new FinancialError(401, message, "UNAUTHORIZED");
export const forbidden = (message = "You do not have permission to access this financial information.") =>
  new FinancialError(403, message, "FORBIDDEN");
export const notFound = (label = "Financial record") =>
  new FinancialError(404, `${label} not found.`, "NOT_FOUND");
export const invalid = (message: string,code = "VALIDATION_ERROR",fieldErrors?: Record<string, string>) =>
  new FinancialError(422,message,code,undefined,fieldErrors);
export const conflict = (message: string,code = "FINANCIAL_CONFLICT") =>
  new FinancialError(409, message, code);
export const financialIntegrityError = () =>
  new FinancialError(500, "The financial information could not be reconciled.", "FINANCIAL_INTEGRITY_ERROR");