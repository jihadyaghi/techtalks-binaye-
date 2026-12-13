// Request validation for the payment APIs (BIN-18). The server never trusts the browser's numbers.
import "server-only";
import { z } from "zod";
import { invalid } from "./errors";
import { MAX_PAYMENT_CENTS, ZERO } from "./money";
import { PAYMENT_ENTRY_TYPES, PAYMENT_STATUSES, type PaymentListFilters } from "./types";

const ID = /^[1-9]\d{0,19}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const REASON_MIN = 5;
export const REASON_MAX = 2000;
export const NOTES_MAX = 1000;

const idString = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((value) => String(value).trim())
    .refine((value) => ID.test(value) && BigInt(value) <= BigInt("18446744073709551615"), `Choose a valid ${label}.`);

const centsString = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .refine((value) => /^-?\d{1,15}$/.test(value), "Enter the amount in whole cents.")
  .transform((value) => BigInt(value));

export function isValidCalendarDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Today in UTC plus one day, so a treasurer ahead of UTC can still record "today". */
function latestAllowedDate(now = new Date()): string {
  const tomorrow = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  return tomorrow.toISOString().slice(0, 10);
}

const paymentDate = z
  .string({ message: "Choose the payment date." })
  .trim()
  .refine(isValidCalendarDate, "Enter a valid payment date.")
  .refine((value) => value >= "2000-01-01", "The payment date is too far in the past.")
  .refine((value) => value <= latestAllowedDate(), "The payment date can't be in the future.");

const reason = (label: string) =>
  z
    .string({ message: `${label} is required.` })
    .trim()
    .min(REASON_MIN, `${label} must be at least ${REASON_MIN} characters.`)
    .max(REASON_MAX, `${label} must be ${REASON_MAX} characters or fewer.`);

const amount = centsString.superRefine((value, ctx) => {
  if (value <= ZERO) ctx.addIssue({ code: "custom", message: "The payment amount must be greater than zero." });
  else if (value > MAX_PAYMENT_CENTS) ctx.addIssue({ code: "custom", message: "The payment amount is too large." });
});

const allocationLine = z.object({
  apartmentDueId: idString("due"),
  amountCents: centsString,
});

const paymentInput = z
  .object({
    apartmentId: idString("apartment"),
    amountCents: amount,
    paymentDate,
    paymentMethod: z.literal("CASH", { message: "Only cash payments are supported." }).default("CASH"),
    notes: z
      .string()
      .trim()
      .max(NOTES_MAX, `Notes must be ${NOTES_MAX} characters or fewer.`)
      .nullish()
      .transform((value) => (value ? value : null)),
    allocationMode: z.enum(["FIFO", "MANUAL"]).default("FIFO"),
    allocations: z.array(allocationLine).max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.allocationMode === "MANUAL" && (!value.allocations || value.allocations.length === 0)) {
      ctx.addIssue({ code: "custom", path: ["allocations"], message: "Allocate the payment to at least one due." });
    }
  });

export type PaymentInput = z.output<typeof paymentInput>;

function fail(error: z.ZodError): never {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "form";
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  throw invalid(error.issues[0]?.message ?? "Please fix the highlighted fields.", "VALIDATION_ERROR", fieldErrors);
}

export function parsePreviewInput(body: unknown): PaymentInput {
  const result = paymentInput.safeParse(body ?? {});
  if (!result.success) fail(result.error);
  return result.data;
}

export function parseRecordInput(body: unknown): PaymentInput & { idempotencyKey: string } {
  const parsed = parsePreviewInput(body);
  const key = (body as { idempotencyKey?: unknown } | null)?.idempotencyKey;
  if (typeof key !== "string" || !UUID.test(key.trim())) {
    throw invalid("A valid idempotency key is required to record a payment.", "VALIDATION_ERROR", { idempotencyKey: "Missing or invalid idempotency key." });
  }
  return { ...parsed, idempotencyKey: key.trim().toLowerCase() };
}

const approveInput = z.object({
  confirm: z.literal(true, { message: "Confirm the approval explicitly." }),
  selfApprovalReason: z
    .string()
    .trim()
    .max(REASON_MAX, `The reason must be ${REASON_MAX} characters or fewer.`)
    .nullish()
    .transform((value) => (value ? value : null)),
});

export function parseApproveInput(body: unknown) {
  const result = approveInput.safeParse(body ?? {});
  if (!result.success) fail(result.error);
  return result.data;
}

export function parseRejectInput(body: unknown) {
  const result = z.object({ reason: reason("A rejection reason") }).safeParse(body ?? {});
  if (!result.success) fail(result.error);
  return result.data;
}

export function parseReversalInput(body: unknown) {
  const result = z
    .object({
      reason: reason("A correction reason"),
      idempotencyKey: z.string().trim().regex(UUID, "Missing or invalid idempotency key.").optional(),
    })
    .safeParse(body ?? {});
  if (!result.success) fail(result.error);
  return result.data;
}

export function validateSelfApprovalReason(value: string | null): string {
  const text = (value ?? "").trim();
  if (text.length < REASON_MIN) {
    throw invalid(
      `You recorded this payment. Self-approval needs a reason of at least ${REASON_MIN} characters.`,
      "SELF_APPROVAL_REASON_REQUIRED",
      { selfApprovalReason: "Explain why you are approving your own payment." },
    );
  }
  return text;
}

export function parseListFilters(params: URLSearchParams): PaymentListFilters {
  const fieldErrors: Record<string, string> = {};
  const get = (key: string) => {
    const value = params.get(key)?.trim();
    return value ? value : undefined;
  };

  const apartmentId = get("apartmentId");
  if (apartmentId && !ID.test(apartmentId)) fieldErrors.apartmentId = "Invalid apartment.";
  const status = get("status")?.toUpperCase();
  if (status && !(PAYMENT_STATUSES as readonly string[]).includes(status)) fieldErrors.status = "Invalid status.";
  const entryType = get("entryType")?.toUpperCase();
  if (entryType && !(PAYMENT_ENTRY_TYPES as readonly string[]).includes(entryType)) fieldErrors.entryType = "Invalid entry type.";
  const dateFrom = get("dateFrom");
  if (dateFrom && !isValidCalendarDate(dateFrom)) fieldErrors.dateFrom = "Invalid start date.";
  const dateTo = get("dateTo");
  if (dateTo && !isValidCalendarDate(dateTo)) fieldErrors.dateTo = "Invalid end date.";
  if (dateFrom && dateTo && !fieldErrors.dateFrom && !fieldErrors.dateTo && dateFrom > dateTo) fieldErrors.dateTo = "The end date is before the start date.";

  const page = Math.max(1, Math.min(10000, Number.parseInt(get("page") ?? "1", 10) || 1));
  const pageSize = Math.max(1, Math.min(100, Number.parseInt(get("pageSize") ?? "20", 10) || 20));

  if (Object.keys(fieldErrors).length > 0) throw invalid("Some filters are invalid.", "VALIDATION_ERROR", fieldErrors);
  return {
    apartmentId,
    status: status as PaymentListFilters["status"],
    entryType: entryType as PaymentListFilters["entryType"],
    dateFrom,
    dateTo,
    page,
    pageSize,
  };
}

