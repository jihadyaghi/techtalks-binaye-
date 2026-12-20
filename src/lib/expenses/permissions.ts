import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { loadRoleCodes } from "@/lib/payments/permissions";
import { ExpenseError } from "./errors";
import { expensePermissionsFor } from "./policy";
import type { ExpensePermissions } from "./types";

const ACTION_MESSAGES: Record<keyof ExpensePermissions, string> = {
  canView: "You do not have permission to access expenses for this building.",
  canRecord: "Only treasurers can record, edit or correct expenses.",
  canReview: "Only building administrators can approve or reject expenses.",
  canManageCategories: "Only building administrators can manage expense categories.",
};

/**
 * Expense permissions of an ACTIVE member of an active, approved building (same role lookup as payments
 * and dues). With lock = true the membership rows are read FOR SHARE, so inside a transaction the result
 * is the current one and can't change before the commit.
 */
export async function loadExpensePermissions(connection: PoolConnection, userId: string, buildingId: string, lock = false): Promise<ExpensePermissions> {
  return expensePermissionsFor(await loadRoleCodes(connection, userId, buildingId, lock));
}

export async function requireExpensePermission(
  connection: PoolConnection,
  userId: string,
  buildingId: string,
  action: keyof ExpensePermissions,
  lock = false,
): Promise<ExpensePermissions> {
  const permissions = await loadExpensePermissions(connection, userId, buildingId, lock);
  if (!permissions.canView) throw new ExpenseError(403, ACTION_MESSAGES.canView, "FORBIDDEN");
  if (!permissions[action]) throw new ExpenseError(403, ACTION_MESSAGES[action], "FORBIDDEN");
  return permissions;
}
