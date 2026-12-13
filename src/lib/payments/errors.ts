import "server-only";
import { HttpError } from "@/lib/http";

export class PaymentError extends HttpError {
  constructor(status: number, message: string, code: string, details?: unknown, fieldErrors?: Record<string, string>) {
    super(status, message, code, details, fieldErrors);
    this.name = "PaymentError";
  }
}

export const forbidden = (message = "Your role in this building doesn't allow this action.") => new PaymentError(403, message, "FORBIDDEN");
export const notFound = (label = "Payment") => new PaymentError(404, `${label} not found.`, "NOT_FOUND");
export const conflict = (message: string, code: string, details?: unknown) => new PaymentError(409, message, code, details);
export const invalid = (message: string, code = "VALIDATION_ERROR", fieldErrors?: Record<string, string>, details?: unknown) =>
  new PaymentError(422, message, code, details, fieldErrors);

/** MySQL errors raised by the 008 triggers and unique keys, translated into API errors. */
export function translateDatabaseError(error: unknown): unknown {
  const e = error as { errno?: number; code?: string; sqlMessage?: string } | null;
  if (!e || typeof e !== "object") return error;

  // SIGNAL SQLSTATE '45000' from a trigger
  if (e.errno === 1644) {
    const message = e.sqlMessage ?? "";
    if (message.includes("IMMUTABLE") || message.includes("DELETE_FORBIDDEN")) {
      return conflict("Reviewed payments can't be changed or deleted. Request a reversal instead.", "PAYMENT_IMMUTABLE");
    }
    if (message === "ALLOCATION_DUE_NOT_ISSUED") return invalid("Payments can only be allocated to issued dues.", "DUE_NOT_ISSUED");
    if (message === "ALLOCATION_DUE_NOT_POSITIVE") return invalid("Cash can't be allocated to a credit or zero-value due.", "DUE_NOT_POSITIVE");
    if (message === "REVERSAL_ORIGINAL_NOT_APPROVED_PAYMENT") return conflict("Only approved payments can be reversed.", "PAYMENT_NOT_REVERSIBLE");
    if (message === "ALLOCATION_PAYMENT_NOT_PENDING") return conflict("This payment has already been reviewed.", "PAYMENT_NOT_PENDING");
    return conflict("The payment change was refused by a financial integrity rule.", "PAYMENT_INTEGRITY");
  }

  if (e.code === "ER_DUP_ENTRY") {
    const message = e.sqlMessage ?? "";
    if (message.includes("uq_payment_approved_reversal") || message.includes("uq_payment_open_reversal")) {
      return conflict("This payment already has a pending or approved reversal.", "REVERSAL_EXISTS");
    }
    if (message.includes("uq_payment_allocation_due")) return invalid("Each due can appear only once in a payment.", "DUPLICATE_DUE");
  }

  if (e.code === "ER_CHECK_CONSTRAINT_VIOLATED") {
    return invalid("The payment breaks a financial integrity rule.", "PAYMENT_INTEGRITY");
  }
  return error;
}
