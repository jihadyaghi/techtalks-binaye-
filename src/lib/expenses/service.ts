import "server-only";
import type { PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import pool from "@/lib/db";
import { createAuditLog, type AuditAction } from "@/lib/audit";
import { ExpenseError } from "./errors";
import { requireExpensePermission } from "./permissions";
import { correctionExceedsExpense, expenseApprovalRule, type ExpenseApprovalRule } from "./policy";
import { parseAmountCents, parseApprovalInput, parseBillingMonth, parseDate, parseExpenseFields, parseId, SELF_APPROVAL_REASON_MIN } from "./validation";
import { getCategory, getCategoryRows, getCorrections, getExpenseNetCents, getExpenseRow, listActiveAdminIds, listExpenseEditors, mapExpense, queryExpenseRows } from "./repository";
import type { ExpenseRow } from "./repository";
import type { ExpenseCategory, ExpensePermissions, ExpenseSummary, ReviewableExpense } from "./types";

async function withConnection<T>(work: (connection: PoolConnection) => Promise<T>) {
  const connection = await pool.getConnection();
  try { return await work(connection); } finally { connection.release(); }
}

async function inTransaction<T>(work: (connection: PoolConnection) => Promise<T>) {
  const connection = await pool.getConnection();
  try {
    // Each read sees the latest committed data, so what is checked after the building lock was acquired is
    // current (same isolation level as membership and assignment changes, which take the same lock).
    await connection.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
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

/**
 * Opens every expense write: rejects callers without the permission, locks the building row (the lock
 * membership, dues and share changes also take), then checks the permission again with a current read, so
 * a role removed while this request was waiting is respected.
 */
async function authorizeWrite(connection: PoolConnection, userId: string, buildingId: string, action: keyof ExpensePermissions) {
  await requireExpensePermission(connection, userId, buildingId, action);
  await lockBuilding(connection, buildingId);
  await requireExpensePermission(connection, userId, buildingId, action, true);
}

/** Expense audit records go to the team's shared audit_logs table, in the caller's transaction. */
function auditExpense(connection: PoolConnection, buildingId: string, userId: string, action: AuditAction, expenseId: string, metadata: Record<string, unknown>) {
  return createAuditLog(connection, { actorUserId: userId, buildingId, action, entityType: "EXPENSE", entityId: expenseId, metadata });
}

type ApprovalState = { rule: ExpenseApprovalRule; involved: ReadonlySet<string> };

/** The approval rule of each given pending expense for this administrator. */
async function loadApprovalStates(connection: PoolConnection, buildingId: string, approverId: string, rows: readonly ExpenseRow[]): Promise<Map<string, ApprovalState>> {
  const ids = rows.map(row => String(row.id));
  if (ids.length === 0) return new Map();
  const admins = await listActiveAdminIds(connection, buildingId);
  const editors = await listExpenseEditors(connection, buildingId, ids);
  return new Map(rows.map(row => {
    const involved = new Set([String(row.created_by), ...(editors.get(String(row.id)) ?? [])]);
    return [String(row.id), { rule: expenseApprovalRule(approverId, involved, admins), involved }];
  }));
}

function formatCents(cents: bigint) {
  const absolute = cents < BigInt(0) ? -cents : cents;
  return `${cents < BigInt(0) ? "-" : ""}${absolute / BigInt(100)}.${String(absolute % BigInt(100)).padStart(2, "0")}`;
}

/**
 * Refuses a correction that would bring the original expense below zero. Called when a correction is
 * created, edited and again when it is approved, always under the building lock.
 */
async function requireCorrectionWithinExpense(connection: PoolConnection, buildingId: string, originalExpenseId: string, correctionCents: string) {
  const net = await getExpenseNetCents(connection, buildingId, originalExpenseId);
  if (correctionExceedsExpense(net, BigInt(correctionCents))) {
    throw new ExpenseError(409, `This correction would bring the expense below zero. Its amount after approved corrections is ${formatCents(net)}.`, "CORRECTION_EXCEEDS_EXPENSE");
  }
  return net;
}

/** The unique key (building_id, name) decides, so two simultaneous requests can't both succeed. */
async function refuseDuplicateCategory<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "ER_DUP_ENTRY") {
      throw new ExpenseError(409, "A category with that name already exists in this building.", "CATEGORY_EXISTS");
    }
    throw error;
  }
}

/** Text typed in the search box is matched literally: % and _ are not wildcards. */
function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, "\\$&");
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
  if (filters.search?.trim()) { clauses.push("e.title LIKE ?"); values.push(`%${escapeLike(filters.search.trim().slice(0, 100))}%`); }
  return { sql: clauses.length ? `AND ${clauses.join(" AND ")}` : "", values };
}

export async function listExpenses(buildingId: string, userId: string, filters: { month?: string | null; categoryId?: string | null; status?: string | null; search?: string | null; page?: string | null }) {
  parseId(buildingId, "Building ID");
  return withConnection(async connection => {
    const permissions = await requireExpensePermission(connection, userId, buildingId, "canView");
    const base = filterSql(filters, false);
    const full = filterSql(filters, true);
    const page = Math.max(1, Math.min(10000, Math.trunc(Number(filters.page)) || 1));
    const limit = 100;
    const rows = await queryExpenseRows(connection, buildingId, full.sql, full.values, limit, (page - 1) * limit);
    const [counts] = await connection.execute<(RowDataPacket & { pending_count: number; approved_count: number; rejected_count: number; approved_total_cents: string })[]>(
      `SELECT SUM(status='PENDING') AS pending_count,SUM(status='APPROVED') AS approved_count,SUM(status='REJECTED') AS rejected_count,
        COALESCE(SUM(CASE WHEN status='APPROVED' THEN amount_cents ELSE 0 END),0) AS approved_total_cents
       FROM expenses e WHERE e.building_id=? ${base.sql}`,
      [buildingId, ...base.values],
    );
    const result = counts[0];
    // The summary counts every status on purpose; the total used for pagination must follow the whole filter.
    const [totals] = await connection.execute<(RowDataPacket & { total_count: number })[]>(
      `SELECT COUNT(*) AS total_count FROM expenses e WHERE e.building_id=? ${full.sql}`,
      [buildingId, ...full.values],
    );
    const summary: ExpenseSummary = {
      approvedTotalCents: String(result.approved_total_cents), pendingCount: Number(result.pending_count ?? 0),
      approvedCount: Number(result.approved_count ?? 0), rejectedCount: Number(result.rejected_count ?? 0),
    };
    const states = await loadApprovalStates(connection, buildingId, userId, permissions.canReview ? rows.filter(row => row.status === "PENDING") : []);
    const expenses: ReviewableExpense[] = rows.map(row => ({ ...mapExpense(row), approvalRule: states.get(String(row.id))?.rule ?? null }));
    return { expenses, summary, totalCount: Number(totals[0].total_count), page, pageSize: limit, permissions };
  });
}

export async function getExpenseDetails(buildingId: string, expenseId: string, userId: string) {
  parseId(buildingId, "Building ID"); parseId(expenseId, "Expense ID");
  return withConnection(async connection => {
    const permissions = await requireExpensePermission(connection, userId, buildingId, "canView");
    const row = await getExpenseRow(connection, buildingId, expenseId);
    if (!row) throw new ExpenseError(404, "Expense not found.", "EXPENSE_NOT_FOUND");
    const correctionRows = await getCorrections(connection, buildingId, expenseId);
    const corrections = correctionRows.map(mapExpense);
    const original = row.original_expense_id ? await getExpenseRow(connection, buildingId, String(row.original_expense_id)) : null;
    const states = await loadApprovalStates(connection, buildingId, userId, permissions.canReview && row.status === "PENDING" ? [row] : []);
    // Net of the expense being corrected: this one, or the original when this is a correction.
    const netAmountCents = (await getExpenseNetCents(connection, buildingId, String(row.original_expense_id ?? row.id))).toString();
    const expense: ReviewableExpense = { ...mapExpense(row), approvalRule: states.get(String(row.id))?.rule ?? null };
    return { expense, netAmountCents, original: original ? mapExpense(original) : null, corrections, permissions };
  });
}

export async function listCategories(buildingId: string, userId: string) {
  parseId(buildingId, "Building ID");
  return withConnection(async connection => {
    await requireExpensePermission(connection, userId, buildingId, "canView");
    const rows = await getCategoryRows(connection, buildingId);
    return rows.map(mapCategory);
  });
}

export async function createExpense(buildingId: string, userId: string, input: Record<string, unknown>) {
  parseId(buildingId, "Building ID");
  const fields = parseExpenseFields(input);
  return inTransaction(async connection => {
    await authorizeWrite(connection, userId, buildingId, "canRecord");
    const category = await getCategory(connection, buildingId, fields.categoryId);
    if (!category) throw new ExpenseError(400, "Choose an active category for this building.", "INVALID_CATEGORY");
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO expenses (building_id,category_id,title,description,amount_cents,expense_date,billing_month,entry_type,status,created_by)
       VALUES (?,?,?,?,?,?,?,'EXPENSE','PENDING',?)`,
      [buildingId, fields.categoryId, fields.title, fields.description, fields.amountCents, fields.expenseDate, fields.billingMonth, userId],
    );
    await auditExpense(connection, buildingId, userId, "EXPENSE_CREATED", String(result.insertId), { title: fields.title, amountCents: fields.amountCents, billingMonth: fields.billingMonth });
    return { id: String(result.insertId), status: "PENDING" as const };
  });
}

export async function updatePendingExpense(buildingId: string, expenseId: string, userId: string, input: Record<string, unknown>) {
  parseId(buildingId, "Building ID"); parseId(expenseId, "Expense ID");
  return inTransaction(async connection => {
    await authorizeWrite(connection, userId, buildingId, "canRecord");
    const row = await getExpenseRow(connection, buildingId, expenseId, true);
    if (!row) throw new ExpenseError(404, "Expense not found.", "EXPENSE_NOT_FOUND");
    if (row.status !== "PENDING") throw new ExpenseError(409, "Only pending expenses can be edited.", "EXPENSE_IMMUTABLE");
    const fields = parseExpenseFields(input, { adjustment: row.entry_type === "ADJUSTMENT" });
    if (row.entry_type === "ADJUSTMENT" && fields.billingMonth !== row.billing_month) throw new ExpenseError(400, "A correction must keep the original billing month.", "BILLING_MONTH_IMMUTABLE");
    if (row.entry_type === "ADJUSTMENT" && fields.categoryId !== String(row.category_id)) throw new ExpenseError(400, "A correction must keep the original expense category.", "CATEGORY_IMMUTABLE");
    if (row.entry_type === "ADJUSTMENT") await requireCorrectionWithinExpense(connection, buildingId, String(row.original_expense_id), fields.amountCents);
    const category = await getCategory(connection, buildingId, fields.categoryId, row.entry_type !== "ADJUSTMENT");
    if (!category) throw new ExpenseError(400, "Choose a valid category for this building.", "INVALID_CATEGORY");
    await connection.execute(
      `UPDATE expenses SET category_id=?,title=?,description=?,amount_cents=?,expense_date=?,billing_month=? WHERE id=? AND building_id=? AND status='PENDING'`,
      [fields.categoryId, fields.title, fields.description, fields.amountCents, fields.expenseDate, row.entry_type === "ADJUSTMENT" ? row.billing_month : fields.billingMonth, expenseId, buildingId],
    );
    await auditExpense(connection, buildingId, userId, "EXPENSE_UPDATED", expenseId, { title: fields.title, amountCents: fields.amountCents });
    return { id: expenseId, status: "PENDING" as const };
  });
}

async function reviewExpense(buildingId: string, expenseId: string, userId: string, status: "APPROVED" | "REJECTED", reason?: string, selfApprovalReason: string | null = null) {
  parseId(buildingId, "Building ID"); parseId(expenseId, "Expense ID");
  if (status === "REJECTED" && (!reason?.trim() || reason.trim().length > 2000)) throw new ExpenseError(400, "Enter a rejection reason (up to 2,000 characters).", "REJECTION_REASON_REQUIRED");
  return inTransaction(async connection => {
    await authorizeWrite(connection, userId, buildingId, "canReview");
    const row = await getExpenseRow(connection, buildingId, expenseId, true);
    if (!row) throw new ExpenseError(404, "Expense not found.", "EXPENSE_NOT_FOUND");
    if (row.status !== "PENDING") throw new ExpenseError(409, "This expense has already been reviewed.", "EXPENSE_ALREADY_REVIEWED");

    let approval: Record<string, unknown> = {};
    if (status === "APPROVED") {
      const { rule, involved } = (await loadApprovalStates(connection, buildingId, userId, [row])).get(String(row.id))!;
      if (rule === "OTHER_ADMIN_REQUIRED") {
        throw new ExpenseError(403, "You recorded or edited this entry. Another building administrator must approve it.", "SELF_APPROVAL_NOT_ALLOWED");
      }
      if (rule === "REASON_REQUIRED" && (selfApprovalReason ?? "").length < SELF_APPROVAL_REASON_MIN) {
        throw new ExpenseError(400, `You recorded or edited this entry. Self-approval needs a reason of at least ${SELF_APPROVAL_REASON_MIN} characters.`, "SELF_APPROVAL_REASON_REQUIRED");
      }
      const selfApproval = rule === "REASON_REQUIRED";
      approval = {
        recordedBy: String(row.created_by),
        editedBy: [...involved].filter(id => id !== String(row.created_by)),
        selfApproval,
        selfApprovalReason: selfApproval ? selfApprovalReason : null,
      };
      if (row.entry_type === "ADJUSTMENT") {
        const net = await requireCorrectionWithinExpense(connection, buildingId, String(row.original_expense_id), row.amount_cents);
        approval = { ...approval, originalExpenseId: String(row.original_expense_id), netBeforeCents: net.toString(), netAfterCents: (net + BigInt(row.amount_cents)).toString() };
      }
    }
    await connection.execute(
      "UPDATE expenses SET status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP(3),rejection_reason=? WHERE id=? AND building_id=? AND status='PENDING'",
      [status, userId, status === "REJECTED" ? reason!.trim() : null, expenseId, buildingId],
    );
    const action = row.entry_type === "ADJUSTMENT"
      ? status === "APPROVED" ? "EXPENSE_ADJUSTMENT_APPROVED" : "EXPENSE_ADJUSTMENT_REJECTED"
      : status === "APPROVED" ? "EXPENSE_APPROVED" : "EXPENSE_REJECTED";
    await auditExpense(connection, buildingId, userId, action, expenseId, { amountCents: row.amount_cents, billingMonth: row.billing_month, entryType: row.entry_type, reason: reason?.trim() ?? null, ...approval });
    return { id: expenseId, status };
  });
}

export async function approveExpense(buildingId: string, expenseId: string, userId: string, input: Record<string, unknown> = {}) {
  return reviewExpense(buildingId, expenseId, userId, "APPROVED", undefined, parseApprovalInput(input).selfApprovalReason);
}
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
    await authorizeWrite(connection, userId, buildingId, "canRecord");
    const original = await getExpenseRow(connection, buildingId, expenseId, true);
    if (!original) throw new ExpenseError(404, "Original expense not found.", "EXPENSE_NOT_FOUND");
    if (original.status !== "APPROVED" || original.entry_type !== "EXPENSE") throw new ExpenseError(409, "Corrections must link to an approved original expense.", "INVALID_CORRECTION_ORIGINAL");
    await requireCorrectionWithinExpense(connection, buildingId, expenseId, amountCents);
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO expenses (building_id,category_id,title,description,amount_cents,expense_date,billing_month,entry_type,original_expense_id,correction_reason,status,created_by)
       VALUES (?,?,?,?,?,?,?,'ADJUSTMENT',?,?,'PENDING',?)`,
      [buildingId, original.category_id, title, description, amountCents, expenseDate, original.billing_month, expenseId, correctionReason, userId],
    );
    await auditExpense(connection, buildingId, userId, "EXPENSE_ADJUSTMENT_CREATED", String(result.insertId), { originalExpenseId: expenseId, amountCents, reason: correctionReason, billingMonth: original.billing_month });
    return { id: String(result.insertId), status: "PENDING" as const, originalExpenseId: expenseId };
  });
}

export async function createCategory(buildingId: string, userId: string, rawName: unknown) {
  parseId(buildingId, "Building ID");
  if (typeof rawName !== "string" || !rawName.trim() || rawName.trim().length > 100) throw new ExpenseError(400, "Category name is required and must be 100 characters or fewer.", "INVALID_CATEGORY_NAME");
  return inTransaction(async connection => {
    await authorizeWrite(connection, userId, buildingId, "canManageCategories");
    const [result] = await refuseDuplicateCategory(connection.execute<ResultSetHeader>("INSERT INTO expense_categories (building_id,name,is_default,is_active,created_by) VALUES (?,?,0,1,?)", [buildingId, rawName.trim(), userId]));
    await createAuditLog(connection, { actorUserId: userId, buildingId, action: "EXPENSE_CATEGORY_CREATED", entityType: "EXPENSE_CATEGORY", entityId: String(result.insertId), metadata: { name: rawName.trim() } });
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
    await authorizeWrite(connection, userId, buildingId, "canManageCategories");
    const [rows] = await connection.execute<(RowDataPacket & { id: string; name: string; is_active: number })[]>("SELECT id,name,is_active FROM expense_categories WHERE id=? AND building_id=? FOR UPDATE", [categoryId, buildingId]);
    if (!rows[0]) throw new ExpenseError(404, "Category not found.", "CATEGORY_NOT_FOUND");
    if (name !== undefined) await refuseDuplicateCategory(connection.execute("UPDATE expense_categories SET name=? WHERE id=? AND building_id=?", [(name as string).trim(), categoryId, buildingId]));
    await connection.execute("UPDATE expense_categories SET is_active=? WHERE id=? AND building_id=?", [isActive ? 1 : 0, categoryId, buildingId]);
    await createAuditLog(connection, {
      actorUserId: userId, buildingId, action: "EXPENSE_CATEGORY_UPDATED", entityType: "EXPENSE_CATEGORY", entityId: categoryId,
      metadata: { previousName: rows[0].name, name: typeof name === "string" ? name.trim() : rows[0].name, previousIsActive: Boolean(rows[0].is_active), isActive },
    });
    return { id: categoryId, name: typeof name === "string" ? name.trim() : rows[0].name, isActive };
  });
}

/** Contract for monthly dues: callers receive approved signed entries only and do their own duplicate-billing checks. */
export async function getApprovedExpensesForDues(buildingId: string, month: string, userId: string) {
  parseId(buildingId, "Building ID"); const billingMonth = parseBillingMonth(month);
  return withConnection(async connection => {
    await requireExpensePermission(connection, userId, buildingId, "canView");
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
    await requireExpensePermission(connection, userId, buildingId, "canView");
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
    await requireExpensePermission(connection, userId, buildingId, "canView");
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
