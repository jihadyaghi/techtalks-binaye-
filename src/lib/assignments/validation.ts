// Pure validation helpers for apartment assignments (no database access).

export const ASSIGNMENT_TYPES = ["OWNER", "TENANT"] as const;
export type AssignmentType = (typeof ASSIGNMENT_TYPES)[number];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True when `value` is a real calendar date written as YYYY-MM-DD. */
export function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Do two date periods share at least one day?
 * Dates are YYYY-MM-DD strings (they compare correctly as text).
 * A null end means the period has no end date.
 */
export function periodsOverlap(
  aStart: string,
  aEnd: string | null,
  bStart: string,
  bEnd: string | null,
): boolean {
  const aEndsBeforeB = aEnd !== null && aEnd < bStart;
  const bEndsBeforeA = bEnd !== null && bEnd < aStart;
  return !aEndsBeforeB && !bEndsBeforeA;
}

export type NewAssignmentInput = {
  userId: string;
  type: AssignmentType;
  startDate: string;
  endDate: string | null;
  notes: string | null;
};

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };
function isRequestObject(
  body: unknown
): body is Record<string, unknown> {
  return (
    typeof body === "object" &&
    body !== null &&
    !Array.isArray(body)
  );
}

function getUnknownFieldErrors(
  body: Record<string, unknown>,
  allowedFields: readonly string[]
): Record<string, string> {
  const errors: Record<string, string> =
    Object.create(null);

  for (const field of Object.keys(body)) {
    if (!allowedFields.includes(field)) {
      errors[field] = "This field is not allowed.";
    }
  }

  return errors;
}

export function validateNewAssignment(body: unknown): ValidationResult<NewAssignmentInput> {
  if (!isRequestObject(body)) {
  return {
    ok: false,
    errors: {
      userId: "The request body must be an object.",
    },
  };
}

const b = body;

const errors = getUnknownFieldErrors(b, [
  "userId",
  "type",
  "startDate",
  "endDate",
  "notes",
]);

  const userId =
  typeof b.userId === "number"
    ? Number.isSafeInteger(b.userId)
      ? String(b.userId)
      : null
    : b.userId;
  if (typeof userId !== "string" || !isPositiveId(userId)) errors.userId = "Choose a person.";

  if (!ASSIGNMENT_TYPES.includes(b.type as AssignmentType)) errors.type = "Type must be OWNER or TENANT.";

  if (!isValidDate(b.startDate)) errors.startDate = "Start date must be a valid date (YYYY-MM-DD).";

  const endDate = b.endDate === undefined || b.endDate === "" ? null : b.endDate;
  if (endDate !== null && !isValidDate(endDate)) {
    errors.endDate = "End date must be a valid date (YYYY-MM-DD).";
  } else if (endDate !== null && isValidDate(b.startDate) && (endDate as string) < b.startDate) {
    errors.endDate = "End date can't be before the start date.";
  }

  let notes: string | null = null;
  if (b.notes !== undefined && b.notes !== null && b.notes !== "") {
    if (typeof b.notes !== "string") errors.notes = "Notes must be text.";
    else if (b.notes.length > 500) errors.notes = "Notes can be at most 500 characters.";
    else notes = b.notes.trim() || null;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      userId: userId as string,
      type: b.type as AssignmentType,
      startDate: b.startDate as string,
      endDate: endDate as string | null,
      notes,
    },
  };
}

export function validateEndAssignment(
  body: unknown
): ValidationResult<{ endDate: string }> {
  if (!isRequestObject(body)) {
    return {
      ok: false,
      errors: {
        endDate: "The request body must be an object.",
      },
    };
  }

  const errors = getUnknownFieldErrors(body, [
    "endDate",
  ]);

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  if (!isValidDate(body.endDate)) {
    return {
      ok: false,
      errors: {
        endDate:
          "End date must be a valid date (YYYY-MM-DD).",
      },
    };
  }

  return {
    ok: true,
    value: { endDate: body.endDate },
  };
}

export function isPositiveId(value: string): boolean {
  return (
    /^[1-9][0-9]{0,19}$/.test(value) &&
    BigInt(value) <= BigInt("18446744073709551615")
  );
}
export type CancelAssignmentInput = {
  reason: string;
};

export function validateCancelAssignment(
  body: unknown
): ValidationResult<CancelAssignmentInput> {
  if (!isRequestObject(body)) {
    return {
      ok: false,
      errors: {
        reason: "A cancellation reason is required.",
      },
    };
  }

  const errors = getUnknownFieldErrors(body, [
    "reason",
  ]);

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  if (typeof body.reason !== "string") {
    return {
      ok: false,
      errors: {
        reason: "A cancellation reason is required.",
      },
    };
  }

  const reason = body.reason.trim();

  if (reason.length === 0 || reason.length > 500) {
    return {
      ok: false,
      errors: {
        reason:
          "Enter a reason between 1 and 500 characters.",
      },
    };
  }

  return {
    ok: true,
    value: { reason },
  };
}