import "server-only";
import type { PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import pool from "@/lib/db";
import { ExpenseError } from "./errors";
import { requireExpenseRole } from "./permissions";
import { parseAmountCents, parseBillingMonth, parseDate, parseExpenseFields, parseId } from "./validation";
import { getCategory, getCategoryRows, getCorrections, getExpenseRow, insertAudit, mapExpense, queryExpenseRows } from "./repository";
import type { ExpenseCategory, ExpenseRole, ExpenseSummary } from "./types";

const MANAGERS: readonly ExpenseRole[] = ["BUILDING_ADMIN", "TREASURER"];
const DEFAULT_CATEGORIES = ["Electricity", "Diesel", "Water", "Cleaning", "Elevator Maintenance", "General Maintenance", "Other"];

async function withConnection<T>(work: (connection: PoolConnection) => Promise<T>) {
  const connection = await pool.getConnection();
  try { return await work(connection); } finally { connection.release(); }
}

async function inTransaction<T>(work: (connection: PoolConnection) => Promise<T>) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

async function lockBuilding(connection: PoolConnection, buildingId: string) {
  const [rows] = await connection.execute<(RowDataPacket & { id: string })[]>("SELECT id FROM buildings WHERE id=? AND is_active=1 FOR UPDATE", [buildingId]);
  if (!rows[0]) throw new ExpenseError(404, "Building not found.", "BUILDING_NOT_FOUND");
}

async function ensureDefaultCategories(connection: PoolConnection, buildingId: string) {
  const values = DEFAULT_CATEGORIES.map(() => "(?,?,1,1)").join(",");
  await connection.execute(`INSERT IGNORE INTO expense_categories (building_id,name,is_default,is_active) VALUES ${values}`, DEFAULT_CATEGORIES.flatMap(name => [buildingId, name]));
}

function mapCategory(row: { id: string; name: string; is_default: number; is_active: number }): ExpenseCategory {
  return { id: String(row.id), name: row.name, isDefault: Boolean(row.is_default), isActive: Boolean(row.is_active) };
}

function filterSql(filters: { month?: string | null; categoryId?: string | null; status?: string | null; search?: string | null }, includeStatus = true) {
  const clauses: string[] = [];
  const values: Array<string | number | null> = [];
  if (filters.month) { const month = parseBillingMonth(filters.month); clauses.push("e.billing_month=?"); values.push(month); }
  if (filters.categoryId) { parseId(filters.categoryId, "Category ID"); clauses.push("e.category_id=?"); values.push(filters.categoryId); }
  if (includeStatus && filters.status && filters.status !== "ALL") {
    if (!["PENDING", "APPROVED", "REJECTED"].includes(filters.status)) throw new ExpenseError(400, "Status filter is invalid.", "INVALID_STATUS");
    clauses.push("e.status=?"); values.push(filters.status);
  }
  if (filters.search?.trim()) { clauses.push("e.title LIKE ?"); values.push(`%${filters.search.trim().slice(0, 100)}%`); }
  return { sql: clauses.length ? `AND ${clauses.join(" AND ")}` : "", values };
}

export async function listExpenses(buildingId: string, userId: string, filters: { month?: string | null; categoryId?: string | null; status?: string | null; search?: string | null; page?: string | null }) {
  parseId(buildingId, "Building ID");
  return withConnection(async connection => {
    const role = await requireExpenseRole(connection, userId, buildingId, MANAGERS);
    const base = filterSql(filters, false);
    const full = filterSql(filters, true);
    const page = Math.max(1, Math.min(10000, Number(filters.page) || 1));
    const limit = 100;
    const rows = await queryExpenseRows(connection, buildingId, full.sql, full.values, limit, (page - 1) * limit);
    const [counts] = await connection.execute<(RowDataPacket & { pending_count: number; approved_count: number; rejected_count: number; approved_total_cents: string; total_count: number })[]>(
      `SELECT SUM(status='PENDING') AS pending_count,SUM(status='APPROVED') AS approved_count,SUM(status='REJECTED') AS rejected_count,
        COALESCE(SUM(CASE WHEN status='APPROVED' THEN amount_cents ELSE 0 END),0) AS approved_total_cents,COUNT(*) AS total_count
       FROM expenses e WHERE e.building_id=? ${base.sql}`,
      [buildingId, ...base.values],
    );
    const result = counts[0];
    const summary: ExpenseSummary = {
      approvedTotalCents: String(result.approved_total_cents), pendingCount: Number(result.pending_count ?? 0),
      approvedCount: Number(result.approved_count ?? 0), rejectedCount: Number(result.rejected_count ?? 0),
    };
    return { expenses: rows.map(mapExpense), summary, totalCount: Number(result.total_count ?? 0), page, pageSize: limit, role };
  });
}

export async function getExpenseDetails(buildingId: string, expenseId: string, userId: string) {
  parseId(buildingId, "Building ID"); parseId(expenseId, "Expense ID");
  return withConnection(async connection => {
    const role = await requireExpenseRole(connection, userId, buildingId, MANAGERS);
    const row = await getExpenseRow(connection, buildingId, expenseId);
    if (!row) throw new ExpenseError(404, "Expense not found.", "EXPENSE_NOT_FOUND");
    const correctionRows = await getCorrections(connection, buildingId, expenseId);
    const corrections = correctionRows.map(mapExpense);
    const original = row.original_expense_id ? await getExpenseRow(connection, buildingId, String(row.original_expense_id)) : null;
    return { expense: mapExpense(row), original: original ? mapExpense(original) : null, corrections, role };
  });
}

export async function listCategories(buildingId: string, userId: string) {
  parseId(buildingId, "Building ID");
  return withConnection(async connection => {
    await requireExpenseRole(connection, userId, buildingId, MANAGERS);
    await ensureDefaultCategories(connection, buildingId);
    const rows = await getCategoryRows(connection, buildingId);
    return rows.map(mapCategory);
  });
}

export async function createExpense(buildingId: string, userId: string, input: Record<string, unknown>) {
  parseId(buildingId, "Building ID");
  const fields = parseExpenseFields(input);
  return inTransaction(async connection => {
    await requireExpenseRole(connection, userId, buildingId, ["TREASURER"]);
    await lockBuilding(connection, buildingId);
    const category = await getCategory(connection, buildingId, fields.categoryId);
    if (!category) throw new ExpenseError(400, "Choose an active category for this building.", "INVALID_CATEGORY");
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO expenses (building_id,category_id,title,description,amount_cents,expense_date,billing_month,entry_type,status,created_by)
       VALUES (?,?,?,?,?,?,?,'EXPENSE','PENDING',?)`,
      [buildingId, fields.categoryId, fields.title, fields.description, fields.amountCents, fields.expenseDate, fields.billingMonth, userId],
    );
    await insertAudit(connection, buildingId, userId, "EXPENSE_CREATED", String(result.insertId), { title: fields.title, amountCents: fields.amountCents, billingMonth: fields.billingMonth });
    return { id: String(result.insertId), status: "PENDING" as const };
  });
}

export async function updatePendingExpense(buildingId: string, expenseId: string, userId: string, input: Record<string, unknown>) {
  parseId(buildingId, "Building ID"); parseId(expenseId, "Expense ID");
  return inTransaction(async connection => {
    await requireExpenseRole(connection, userId, buildingId, ["TREASURER"]);
    await lockBuilding(connection, buildingId);
    const row = await getExpenseRow(connection, buildingId, expenseId, true);
    if (!row) throw new ExpenseError(404, "Expense not found.", "EXPENSE_NOT_FOUND");
    if (row.status !== "PENDING") throw new ExpenseError(409, "Only pending expenses can be edited.", "EXPENSE_IMMUTABLE");
    const fields = parseExpenseFields(input, { adjustment: row.entry_type === "ADJUSTMENT" });
    if (row.entry_type === "ADJUSTMENT" && fields.billingMonth !== row.billing_month) throw new ExpenseError(400, "A correction must keep the original billing month.", "BILLING_MONTH_IMMUTABLE");
    if (row.entry_type === "ADJUSTMENT" && fields.categoryId !== String(row.category_id)) throw new ExpenseError(400, "A correction must keep the original expense category.", "CATEGORY_IMMUTABLE");
    const category = await getCategory(connection, buildingId, fields.categoryId, row.entry_type !== "ADJUSTMENT");
    if (!category) throw new ExpenseError(400, "Choose a valid category for this building.", "INVALID_CATEGORY");
    await connection.execute(
      `UPDATE expenses SET category_id=?,title=?,description=?,amount_cents=?,expense_date=?,billing_month=? WHERE id=? AND building_id=? AND status='PENDING'`,
      [fields.categoryId, fields.title, fields.description, fields.amountCents, fields.expenseDate, row.entry_type === "ADJUSTMENT" ? row.billing_month : fields.billingMonth, expenseId, buildingId],
    );
    await insertAudit(connection, buildingId, userId, "EXPENSE_UPDATED", expenseId, { title: fields.title, amountCents: fields.amountCents });
    return { id: expenseId, status: "PENDING" as const };
  });
}

async function reviewExpense(buildingId: string, expenseId: string, userId: string, status: "APPROVED" | "REJECTED", reason?: string) {
  parseId(buildingId, "Building ID"); parseId(expenseId, "Expense ID");
  if (status === "REJECTED" && (!reason?.trim() || reason.trim().length > 2000)) throw new ExpenseError(400, "Enter a rejection reason (up to 2,000 characters).", "REJECTION_REASON_REQUIRED");
  return inTransaction(async connection => {
    await requireExpenseRole(connection, userId, buildingId, ["BUILDING_ADMIN"]);
    await lockBuilding(connection, buildingId);
    const row = await getExpenseRow(connection, buildingId, expenseId, true);
    if (!row) throw new ExpenseError(404, "Expense not found.", "EXPENSE_NOT_FOUND");
    if (row.status !== "PENDING") throw new ExpenseError(409, "This expense has already been reviewed.", "EXPENSE_ALREADY_REVIEWED");
    await connection.execute(
      "UPDATE expenses SET status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP(3),rejection_reason=? WHERE id=? AND building_id=? AND status='PENDING'",
      [status, userId, status === "REJECTED" ? reason!.trim() : null, expenseId, buildingId],
    );
    const action = row.entry_type === "ADJUSTMENT"
      ? status === "APPROVED" ? "EXPENSE_ADJUSTMENT_APPROVED" : "EXPENSE_ADJUSTMENT_REJECTED"
      : status === "APPROVED" ? "EXPENSE_APPROVED" : "EXPENSE_REJECTED";
    await insertAudit(connection, buildingId, userId, action, expenseId, { amountCents: row.amount_cents, billingMonth: row.billing_month, entryType: row.entry_type, reason: reason?.trim() ?? null });
    return { id: expenseId, status };
  });
}

export const approveExpense = (buildingId: string, expenseId: string, userId: string) => reviewExpense(buildingId, expenseId, userId, "APPROVED");
export const rejectExpense = (buildingId: string, expenseId: string, userId: string, reason: string) => reviewExpense(buildingId, expenseId, userId, "REJECTED", reason);

export async function createAdjustment(buildingId: string, expenseId: string, userId: string, input: Record<string, unknown>) {
  parseId(buildingId, "Building ID"); parseId(expenseId, "Expense ID");
  const title = typeof input.title === "string" && input.title.trim() ? input.title.trim() : "Correction";
  if (title.length > 200) throw new ExpenseError(400, "Title must be 200 characters or fewer.", "INVALID_TITLE");
  if (typeof input.reason !== "string" || !input.reason.trim() || input.reason.trim().length > 2000) throw new ExpenseError(400, "A correction reason is required (up to 2,000 characters).", "CORRECTION_REASON_REQUIRED");
  const correctionReason = input.reason.trim();
  const amountCents = parseAmountCents(input.amount, true);
  const expenseDate = parseDate(input.expenseDate, "Expense date");
  const description = typeof input.description === "string" && input.description.trim() ? input.description.trim() : null;
  if (description && description.length > 5000) throw new ExpenseError(400, "Description must be 5,000 characters or fewer.", "INVALID_DESCRIPTION");
  return inTransaction(async connection => {
    await requireExpenseRole(connection, userId, buildingId, ["TREASURER"]);
    await lockBuilding(connection, buildingId);
    const original = await getExpenseRow(connection, buildingId, expenseId, true);
    if (!original) throw new ExpenseError(404, "Original expense not found.", "EXPENSE_NOT_FOUND");
    if (original.status !== "APPROVED" || original.entry_type !== "EXPENSE") throw new ExpenseError(409, "Corrections must link to an approved original expense.", "INVALID_CORRECTION_ORIGINAL");
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO expenses (building_id,category_id,title,description,amount_cents,expense_date,billing_month,entry_type,original_expense_id,correction_reason,status,created_by)
       VALUES (?,?,?,?,?,?,?,'ADJUSTMENT',?,?,'PENDING',?)`,
      [buildingId, original.category_id, title, description, amountCents, expenseDate, original.billing_month, expenseId, correctionReason, userId],
    );
    await insertAudit(connection, buildingId, userId, "EXPENSE_ADJUSTMENT_CREATED", String(result.insertId), { originalExpenseId: expenseId, amountCents, reason: correctionReason, billingMonth: original.billing_month });
    return { id: String(result.insertId), status: "PENDING" as const, originalExpenseId: expenseId };
  });
}

export async function createCategory(buildingId: string, userId: string, rawName: unknown) {
  parseId(buildingId, "Building ID");
  if (typeof rawName !== "string" || !rawName.trim() || rawName.trim().length > 100) throw new ExpenseError(400, "Category name is required and must be 100 characters or fewer.", "INVALID_CATEGORY_NAME");
  return inTransaction(async connection => {
    await requireExpenseRole(connection, userId, buildingId, ["BUILDING_ADMIN"]);
    await lockBuilding(connection, buildingId);
    const [result] = await connection.execute<ResultSetHeader>("INSERT INTO expense_categories (building_id,name,is_default,is_active,created_by) VALUES (?,?,0,1,?)", [buildingId, rawName.trim(), userId]);
    return { id: String(result.insertId), name: rawName.trim(), isDefault: false, isActive: true };
  });
}

export async function updateCategory(buildingId: string, categoryId: string, userId: string, input: Record<string, unknown>) {
  parseId(buildingId, "Building ID"); parseId(categoryId, "Category ID");
  const isActive = input.isActive;
  if (typeof isActive !== "boolean") throw new ExpenseError(400, "isActive must be true or false.", "INVALID_CATEGORY_STATUS");
  const name = input.name;
  if (name !== undefined && (typeof name !== "string" || !name.trim() || name.trim().length > 100)) throw new ExpenseError(400, "Category name must be 1–100 characters.", "INVALID_CATEGORY_NAME");
  return inTransaction(async connection => {
    await requireExpenseRole(connection, userId, buildingId, ["BUILDING_ADMIN"]);
    await lockBuilding(connection, buildingId);
    const [rows] = await connection.execute<(RowDataPacket & { id: string; name: string })[]>("SELECT id,name FROM expense_categories WHERE id=? AND building_id=? FOR UPDATE", [categoryId, buildingId]);
    if (!rows[0]) throw new ExpenseError(404, "Category not found.", "CATEGORY_NOT_FOUND");
    if (name !== undefined) await connection.execute("UPDATE expense_categories SET name=? WHERE id=? AND building_id=?", [(name as string).trim(), categoryId, buildingId]);
    await connection.execute("UPDATE expense_categories SET is_active=? WHERE id=? AND building_id=?", [isActive ? 1 : 0, categoryId, buildingId]);
    return { id: categoryId, name: typeof name === "string" ? name.trim() : rows[0].name, isActive };
  });
}

/** Contract for monthly dues: callers receive approved signed entries only and do their own duplicate-billing checks. */
export async function getApprovedExpensesForDues(buildingId: string, month: string, userId: string) {
  parseId(buildingId, "Building ID"); const billingMonth = parseBillingMonth(month);
  return withConnection(async connection => {
    await requireExpenseRole(connection, userId, buildingId, MANAGERS);
    const [rows] = await connection.execute<(RowDataPacket & { id: string; building_id: string; billing_month: string; amount_cents: string; status: string; entry_type: string; original_expense_id: string | null })[]>(
      `SELECT id,building_id,DATE_FORMAT(billing_month,'%Y-%m-%d') AS billing_month,CAST(amount_cents AS CHAR) AS amount_cents,status,entry_type,original_expense_id
         FROM expenses WHERE building_id=? AND billing_month=? AND status='APPROVED' ORDER BY id`, [buildingId, billingMonth],
    );
    return rows.map(row => ({ id: String(row.id), buildingId: String(row.building_id), billingMonth: row.billing_month, amountCents: String(row.amount_cents), status: row.status, entryType: row.entry_type, originalExpenseId: row.original_expense_id ? String(row.original_expense_id) : null }));
  });
}

export async function getMonthlyExpenseSummary(buildingId: string, month: string, userId: string) {
  parseId(buildingId, "Building ID"); const billingMonth = parseBillingMonth(month);
  return withConnection(async connection => {
    await requireExpenseRole(connection, userId, buildingId, MANAGERS);
    const [rows] = await connection.execute<(RowDataPacket & { total_cents: string; expense_count: number })[]>(
      "SELECT COALESCE(SUM(amount_cents),0) AS total_cents,COUNT(*) AS expense_count FROM expenses WHERE building_id=? AND billing_month=? AND status='APPROVED'", [buildingId, billingMonth],
    );
    return { billingMonth, approvedTotalCents: String(rows[0].total_cents), approvedEntryCount: Number(rows[0].expense_count) };
  });
}

/** Small dashboard contract: approved monthly total, building-wide pending count, recent activity, and category labels. */
export async function getExpenseDashboardData(buildingId: string, month: string, userId: string) {
  parseId(buildingId, "Building ID"); const billingMonth = parseBillingMonth(month);
  return withConnection(async connection => {
    await requireExpenseRole(connection, userId, buildingId, MANAGERS);
    const [summaryRows] = await connection.execute<(RowDataPacket & { total_cents: string; entry_count: number })[]>(
      "SELECT COALESCE(SUM(amount_cents),0) AS total_cents,COUNT(*) AS entry_count FROM expenses WHERE building_id=? AND billing_month=? AND status='APPROVED'", [buildingId, billingMonth],
    );
    const [pendingRows] = await connection.execute<(RowDataPacket & { pending_count: number })[]>("SELECT COUNT(*) AS pending_count FROM expenses WHERE building_id=? AND status='PENDING'", [buildingId]);
    const [recentRows] = await connection.execute<(RowDataPacket & { id: string; title: string; amount_cents: string; status: string; entry_type: string; original_expense_id: string | null; category_name: string; created_at: string })[]>(
      `SELECT e.id,e.title,CAST(e.amount_cents AS CHAR) AS amount_cents,e.status,e.entry_type,e.original_expense_id,c.name AS category_name,
              DATE_FORMAT(e.created_at,'%Y-%m-%dT%H:%i:%sZ') AS created_at
         FROM expenses e JOIN expense_categories c ON c.id=e.category_id AND c.building_id=e.building_id
        WHERE e.building_id=? ORDER BY e.created_at DESC,e.id DESC LIMIT 5`, [buildingId],
    );
    const categoryRows = await getCategoryRows(connection, buildingId);
    return {
      billingMonth,
      approvedTotalCents: String(summaryRows[0].total_cents),
      approvedEntryCount: Number(summaryRows[0].entry_count),
      pendingCount: Number(pendingRows[0].pending_count),
      recentExpenses: recentRows.map(row => ({ id: String(row.id), title: row.title, amountCents: String(row.amount_cents), status: row.status, entryType: row.entry_type, originalExpenseId: row.original_expense_id ? String(row.original_expense_id) : null, categoryName: row.category_name, createdAt: row.created_at })),
      categories: categoryRows.map(mapCategory),
    };
  });
}
