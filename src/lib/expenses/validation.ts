import { ExpenseError } from "./errors";

export function parseAmountCents(value: unknown, allowNegative = false): string {
  if (typeof value !== "string") throw new ExpenseError(400, "Enter the amount as a decimal string.", "INVALID_AMOUNT");
  const raw = value.trim();
  const match = /^(-?)(0|[1-9]\d{0,16})(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) throw new ExpenseError(400, "Amount must be a valid number with up to two decimal places and no commas.", "INVALID_AMOUNT");
  const cents = BigInt(match[2]) * BigInt(100) + BigInt(((match[3] ?? "") + "00").slice(0, 2));
  if (cents > BigInt("9223372036854775807")) throw new ExpenseError(400, "Amount exceeds the database’s supported limit.", "INVALID_AMOUNT");
  const signed = match[1] ? -cents : cents;
  if (signed === BigInt(0) || (!allowNegative && signed < BigInt(0))) throw new ExpenseError(400, allowNegative ? "Adjustment cannot be zero." : "Amount must be greater than zero.", "INVALID_AMOUNT");
  return signed.toString();
}

// Same range as the financial dashboard, so every recorded expense can be reported.
const MIN_YEAR = 2000;
const MAX_YEAR = 2099;

function isSupportedYear(value: string): boolean {
  const year = Number(value.slice(0, 4));
  return year >= MIN_YEAR && year <= MAX_YEAR;
}

export function parseDate(value: unknown, label: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new ExpenseError(400, `${label} must be a valid date.`, "INVALID_DATE");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new ExpenseError(400, `${label} must be a valid date.`, "INVALID_DATE");
  if (!isSupportedYear(value)) throw new ExpenseError(400, `${label} must be between the years ${MIN_YEAR} and ${MAX_YEAR}.`, "INVALID_DATE");
  return value;
}

export function parseBillingMonth(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new ExpenseError(400, "Choose a valid billing month.", "INVALID_BILLING_MONTH");
  if (!isSupportedYear(value)) throw new ExpenseError(400, `The billing month must be between the years ${MIN_YEAR} and ${MAX_YEAR}.`, "INVALID_BILLING_MONTH");
  return `${value}-01`;
}

export function parseExpenseFields(input: Record<string, unknown>, options: { adjustment?: boolean } = {}) {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title || title.length > 200) throw new ExpenseError(400, "Title is required and must be 200 characters or fewer.", "INVALID_TITLE");
  if (typeof input.categoryId !== "string" || !/^[1-9]\d*$/.test(input.categoryId)) throw new ExpenseError(400, "Choose a valid category.", "INVALID_CATEGORY");
  const description = input.description == null ? "" : typeof input.description === "string" ? input.description.trim() : null;
  if (description === null || description.length > 5000) throw new ExpenseError(400, "Description must be 5,000 characters or fewer.", "INVALID_DESCRIPTION");
  return {
    title,
    categoryId: input.categoryId,
    amountCents: parseAmountCents(input.amount, options.adjustment ?? false),
    expenseDate: parseDate(input.expenseDate, "Expense date"),
    billingMonth: parseBillingMonth(input.billingMonth),
    description: description || null,
  };
}

export const SELF_APPROVAL_REASON_MIN = 5;
const SELF_APPROVAL_REASON_MAX = 2000;

/** Body of an approval: { selfApprovalReason?: string | null }. An absent body means no reason. */
export function parseApprovalInput(input: Record<string, unknown>): { selfApprovalReason: string | null } {
  const value = input.selfApprovalReason;
  if (value === undefined || value === null) return { selfApprovalReason: null };
  if (typeof value !== "string") throw new ExpenseError(400, "The self-approval reason must be text.", "INVALID_SELF_APPROVAL_REASON");
  const reason = value.trim();
  if (reason.length > SELF_APPROVAL_REASON_MAX) throw new ExpenseError(400, "The self-approval reason must be 2,000 characters or fewer.", "INVALID_SELF_APPROVAL_REASON");
  return { selfApprovalReason: reason || null };
}

export function parseId(value: string, label = "ID") {
  if (!/^[1-9]\d{0,19}$/.test(value) || BigInt(value) > BigInt("18446744073709551615")) throw new ExpenseError(400, `${label} is invalid.`, "INVALID_ID");
}
