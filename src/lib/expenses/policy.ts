import type { ExpensePermissions } from "./types";

/**
 * What a member may do with shared expenses, derived from every role they hold (not only the
 * strongest one). Client-safe and database-free, so it can be unit tested.
 *   record, edit, correct:             TREASURER
 *   approve, reject, manage categories: BUILDING_ADMIN
 */
export function expensePermissionsFor(roles: ReadonlySet<string>): ExpensePermissions {
  const isAdmin = roles.has("BUILDING_ADMIN");
  const isTreasurer = roles.has("TREASURER");
  return {
    canView: isAdmin || isTreasurer,
    canRecord: isTreasurer,
    canReview: isAdmin,
    canManageCategories: isAdmin,
  };
}

/** Whether a building administrator may approve a pending expense or correction. */
export type ExpenseApprovalRule = "ALLOWED" | "REASON_REQUIRED" | "OTHER_ADMIN_REQUIRED";

/**
 * Separation of duties, the same principle as payments (BIN-18, decision 7): whoever recorded an entry
 * approves it only when no other administrator can, and must then give a reason.
 * `involved` holds everyone who recorded or edited the entry. Editing counts because it can change the
 * amount; an administrator who is involved is therefore not an eligible independent approver either.
 */
export function expenseApprovalRule(approverId: string, involved: ReadonlySet<string>, activeAdminIds: readonly string[]): ExpenseApprovalRule {
  if (!involved.has(approverId)) return "ALLOWED";
  return activeAdminIds.some((id) => !involved.has(id)) ? "OTHER_ADMIN_REQUIRED" : "REASON_REQUIRED";
}

/**
 * A correction is refused when it brings the expense (original amount plus approved corrections) below
 * zero. Only negative corrections are limited: a positive one never lowers the net, and must stay possible
 * on older expenses that are already below zero.
 */
export function correctionExceedsExpense(netCents: bigint, correctionCents: bigint): boolean {
  return correctionCents < BigInt(0) && netCents + correctionCents < BigInt(0);
}
