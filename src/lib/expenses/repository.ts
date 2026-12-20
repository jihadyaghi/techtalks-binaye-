import "server-only";
import type { PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import type { Expense } from "./types";

export const EXPENSE_SELECT = `SELECT e.id,e.building_id,e.category_id,c.name AS category_name,e.title,e.description,
 CAST(e.amount_cents AS CHAR) AS amount_cents,DATE_FORMAT(e.expense_date,'%Y-%m-%d') AS expense_date,
 DATE_FORMAT(e.billing_month,'%Y-%m-%d') AS billing_month,e.entry_type,e.original_expense_id,e.correction_reason,
 e.status,e.created_by,creator.name AS created_by_name,DATE_FORMAT(e.created_at,'%Y-%m-%dT%H:%i:%sZ') AS created_at,
 e.reviewed_by,reviewer.name AS reviewed_by_name,DATE_FORMAT(e.reviewed_at,'%Y-%m-%dT%H:%i:%sZ') AS reviewed_at,e.rejection_reason
 FROM expenses e JOIN expense_categories c ON c.id=e.category_id AND c.building_id=e.building_id
 JOIN users creator ON creator.id=e.created_by LEFT JOIN users reviewer ON reviewer.id=e.reviewed_by`;

export type ExpenseRow = RowDataPacket & {
  id: string; building_id: string; category_id: string; category_name: string; title: string; description: string | null;
  amount_cents: string; expense_date: string; billing_month: string; entry_type: "EXPENSE" | "ADJUSTMENT";
  original_expense_id: string | null; correction_reason: string | null; status: "PENDING" | "APPROVED" | "REJECTED";
  created_by: string; created_by_name: string; created_at: string; reviewed_by: string | null;
  reviewed_by_name: string | null; reviewed_at: string | null; rejection_reason: string | null;
};

export function mapExpense(row: ExpenseRow): Expense {
  return {
    id: String(row.id), buildingId: String(row.building_id), categoryId: String(row.category_id), categoryName: row.category_name,
    title: row.title, description: row.description, amountCents: String(row.amount_cents), expenseDate: row.expense_date,
    billingMonth: row.billing_month, entryType: row.entry_type, originalExpenseId: row.original_expense_id ? String(row.original_expense_id) : null,
    correctionReason: row.correction_reason, status: row.status, createdBy: String(row.created_by), createdByName: row.created_by_name,
    createdAt: row.created_at, reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null, reviewedByName: row.reviewed_by_name,
    reviewedAt: row.reviewed_at, rejectionReason: row.rejection_reason,
  };
}

export async function getExpenseRow(connection: PoolConnection, buildingId: string, expenseId: string, lock = false) {
  const [rows] = await connection.execute<ExpenseRow[]>(`${EXPENSE_SELECT} WHERE e.building_id=? AND e.id=? ${lock ? "FOR UPDATE" : ""}`, [buildingId, expenseId]);
  return rows[0] ?? null;
}

/** Original amount plus its approved signed corrections. */
export async function getExpenseNetCents(connection: PoolConnection, buildingId: string, originalExpenseId: string): Promise<bigint> {
  const [rows] = await connection.execute<(RowDataPacket & { amount_cents: string })[]>(
    `SELECT CAST(amount_cents AS CHAR) AS amount_cents FROM expenses
      WHERE building_id=? AND (id=? OR (original_expense_id=? AND entry_type='ADJUSTMENT' AND status='APPROVED'))`,
    [buildingId, originalExpenseId, originalExpenseId],
  );
  return rows.reduce((sum, row) => sum + BigInt(row.amount_cents), BigInt(0));
}

/** Active building administrators with an active account: the members who can approve expenses. */
export async function listActiveAdminIds(connection: PoolConnection, buildingId: string): Promise<string[]> {
  const [rows] = await connection.execute<(RowDataPacket & { id: string })[]>(
    `SELECT CAST(m.user_id AS CHAR) AS id
       FROM building_memberships m
       JOIN users u ON u.id=m.user_id AND u.is_active=1
       JOIN membership_roles mr ON mr.membership_id=m.id
       JOIN roles r ON r.id=mr.role_id AND r.code='BUILDING_ADMIN'
      WHERE m.building_id=? AND m.status='ACTIVE'`,
    [buildingId],
  );
  return rows.map(row => row.id);
}

/** Everyone who edited each pending expense, from its audit records. */
export async function listExpenseEditors(connection: PoolConnection, buildingId: string, expenseIds: readonly string[]): Promise<Map<string, Set<string>>> {
  const editors = new Map<string, Set<string>>();
  if (expenseIds.length === 0) return editors;
  const [rows] = await connection.query<(RowDataPacket & { entity_id: string; actor_id: string })[]>(
    `SELECT CAST(entity_id AS CHAR) AS entity_id,CAST(actor_user_id AS CHAR) AS actor_id FROM audit_logs
      WHERE entity_type='EXPENSE' AND entity_id IN (?) AND building_id=? AND action='EXPENSE_UPDATED'`,
    [expenseIds, buildingId],
  );
  for (const row of rows) editors.set(row.entity_id, (editors.get(row.entity_id) ?? new Set()).add(row.actor_id));
  return editors;
}

export async function getCorrections(connection: PoolConnection, buildingId: string, originalExpenseId: string) {
  const [rows] = await connection.execute<ExpenseRow[]>(`${EXPENSE_SELECT} WHERE e.building_id=? AND e.original_expense_id=? ORDER BY e.created_at DESC,e.id DESC`, [buildingId, originalExpenseId]);
  return rows;
}

export async function queryExpenseRows(connection: PoolConnection, buildingId: string, where: string, values: Array<string | number | null>, limit: number, offset: number) {
  const [rows] = await connection.execute<ExpenseRow[]>(`${EXPENSE_SELECT} WHERE e.building_id=? ${where} ORDER BY e.billing_month DESC,e.expense_date DESC,e.id DESC LIMIT ? OFFSET ?`, [buildingId, ...values, limit, offset]);
  return rows;
}

export async function getCategory(connection: PoolConnection, buildingId: string, categoryId: string, activeOnly = true) {
  const [rows] = await connection.execute<(RowDataPacket & { id: string; name: string; is_active: number })[]>(`SELECT id,name,is_active FROM expense_categories WHERE building_id=? AND id=? ${activeOnly ? "AND is_active=1" : ""} LIMIT 1`, [buildingId, categoryId]);
  return rows[0] ?? null;
}

export async function getCategoryRows(connection: PoolConnection, buildingId: string) {
  const [rows] = await connection.execute<(RowDataPacket & { id: string; name: string; is_default: number; is_active: number })[]>("SELECT id,name,is_default,is_active FROM expense_categories WHERE building_id=? ORDER BY is_active DESC,name,id", [buildingId]);
  return rows;
}

export type InsertResult = ResultSetHeader;
