// Shared expenses, categories and the negative-dues path against real MySQL.
// Run: TEST_DB_HOST=... TEST_DB_NAME=binaye_expenses_test npm run test:expenses:db
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import type { Pool } from "mysql2/promise";
import { adminConnection, createTestDatabase, ids, testDb } from "../support/payments-db.ts";

const DATABASE = "binaye_expenses_test";
const B = ids.building;

let pool: Pool;
let svc: typeof import("@/lib/expenses/service");
let dues: typeof import("@/lib/dues/service");
let payments: typeof import("@/lib/payments/service");
let statements: typeof import("@/lib/statements/repository");
let ledger: typeof import("@/lib/statements/ledger");
let financial: typeof import("@/lib/financial/repository");
let calculations: typeof import("@/lib/financial/calculations");
let collection: typeof import("@/lib/financial/collection-repository");

async function sql<T = unknown>(query: string, params: unknown[] = []): Promise<T> {
  assert.equal(testDb.name, DATABASE, "Unsafe database name.");
  const db = await adminConnection();
  try {
    const [rows] = await db.query(query, params);
    return rows as T;
  } finally {
    await db.end();
  }
}

async function expectError(promise: Promise<unknown>, status: number, code: string) {
  await assert.rejects(promise, (error: { status?: number; code?: string; message?: string }) => {
    assert.equal(error.code, code, error.message);
    assert.equal(error.status, status, error.message);
    return true;
  });
}

async function setRoles(userId: string, roles: string[], buildingId = B) {
  await sql("DELETE mr FROM membership_roles mr JOIN building_memberships m ON m.id = mr.membership_id WHERE m.user_id = ? AND m.building_id = ?", [userId, buildingId]);
  if (roles.length) {
    await sql("INSERT INTO membership_roles (membership_id, role_id) SELECT m.id, r.id FROM building_memberships m JOIN roles r WHERE m.user_id = ? AND m.building_id = ? AND r.code IN (?)", [userId, buildingId, roles]);
  }
}

let category = "";
const MONTH = "2027-03";

function body(overrides: Record<string, unknown> = {}) {
  return { title: "Water pump", categoryId: category, amount: "100.00", expenseDate: "2027-03-05", billingMonth: MONTH, description: "", ...overrides };
}
const create = (userId: string = ids.treasurer, overrides: Record<string, unknown> = {}, buildingId = B) => svc.createExpense(buildingId, userId, body(overrides));
async function approved(amount: string, overrides: Record<string, unknown> = {}) {
  const { id } = await create(ids.treasurer, { amount, ...overrides });
  await svc.approveExpense(B, id, ids.adminB);
  return id;
}

describe("Expense management database integration", { skip: !testDb.enabled && "set TEST_DB_HOST to run", concurrency: false }, () => {
  before(async () => {
    assert.equal(testDb.name, DATABASE, `Use the dedicated ${DATABASE} database.`);
    await createTestDatabase();
    process.env.DB_HOST = testDb.host;
    process.env.DB_PORT = String(testDb.port);
    process.env.DB_USER = testDb.user;
    process.env.DB_PASSWORD = testDb.password;
    process.env.DB_NAME = testDb.name;
    pool = (await import("@/lib/db")).default;
    svc = await import("@/lib/expenses/service");
    dues = await import("@/lib/dues/service");
    payments = await import("@/lib/payments/service");
    statements = await import("@/lib/statements/repository");
    ledger = await import("@/lib/statements/ledger");
    financial = await import("@/lib/financial/repository");
    calculations = await import("@/lib/financial/calculations");
    collection = await import("@/lib/financial/collection-repository");
  });

  beforeEach(async () => {
    await sql("DELETE FROM dues_batch_expenses");
    await sql("DELETE d FROM apartment_dues d JOIN dues_batches b ON b.id = d.batch_id WHERE b.billing_month >= '2027-01-01'");
    await sql("DELETE FROM dues_batches WHERE billing_month >= '2027-01-01'");
    await sql("UPDATE expenses SET original_expense_id = NULL, entry_type = 'EXPENSE', correction_reason = NULL, amount_cents = ABS(amount_cents)");
    await sql("DELETE FROM expenses");
    await sql("DELETE FROM expense_categories");
    await sql("DELETE FROM audit_logs");
    await sql("UPDATE building_memberships SET status = 'ACTIVE', deactivated_at = NULL");
    await sql("UPDATE users SET is_active = 1");
    await sql("UPDATE buildings SET is_active = 1");
    await setRoles(ids.adminA, ["BUILDING_ADMIN", "TREASURER"]);
    await setRoles(ids.adminB, ["BUILDING_ADMIN"]);
    await setRoles(ids.treasurer, ["TREASURER"]);
    await setRoles(ids.resident, ["RESIDENT"]);
    category = (await svc.createCategory(B, ids.adminB, "Water")).id;
  });

  after(async () => {
    await pool?.end();
  });

  // ---- categories ----------------------------------------------------------

  it("EXP-DB01 stores the creator of a custom category and audits it", async () => {
    const created = await svc.createCategory(B, ids.adminB, "  Garden  ");
    assert.equal(created.name, "Garden");
    const [row] = await sql<{ created_by: string; is_default: number }[]>("SELECT created_by, is_default FROM expense_categories WHERE id = ?", [created.id]);
    assert.equal(String(row.created_by), ids.adminB);
    assert.equal(row.is_default, 0);
    const audit = await sql<{ action: string }[]>("SELECT action FROM audit_logs WHERE entity_type = 'EXPENSE_CATEGORY' AND entity_id = ?", [created.id]);
    assert.deepEqual(audit.map((entry) => entry.action), ["EXPENSE_CATEGORY_CREATED"]);
  });

  it("EXP-DB02 reading categories never writes", async () => {
    const before = await sql<{ n: number }[]>("SELECT COUNT(*) AS n FROM expense_categories");
    for (let i = 0; i < 3; i += 1) assert.equal((await svc.listCategories(B, ids.treasurer)).length, 1);
    await Promise.all(Array.from({ length: 5 }, () => svc.listCategories(B, ids.adminB)));
    assert.deepEqual(await sql("SELECT COUNT(*) AS n FROM expense_categories"), before);
  });

  it("EXP-DB03 answers 409 for a duplicate name, ignoring case and spaces", async () => {
    await expectError(svc.createCategory(B, ids.adminB, "Water"), 409, "CATEGORY_EXISTS");
    await expectError(svc.createCategory(B, ids.adminB, " WATER "), 409, "CATEGORY_EXISTS");
    const other = await svc.createCategory(B, ids.adminB, "Garden");
    await expectError(svc.updateCategory(B, other.id, ids.adminB, { name: "water", isActive: true }), 409, "CATEGORY_EXISTS");
  });

  it("EXP-DB04 simultaneous creation of one name succeeds exactly once", async () => {
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => svc.createCategory(B, ids.adminB, "Elevator")));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    for (const r of results) if (r.status === "rejected") assert.equal(r.reason.code, "CATEGORY_EXISTS");
  });

  it("EXP-DB05 allows the same name in another building", async () => {
    assert.ok((await svc.createCategory(ids.otherBuilding, ids.outsider, "Water")).id);
  });

  // ---- permissions ---------------------------------------------------------

  it("EXP-DB06 treasurer records and edits, but can't review or manage categories", async () => {
    const { id } = await create();
    await svc.updatePendingExpense(B, id, ids.treasurer, body({ amount: "120" }));
    await expectError(svc.approveExpense(B, id, ids.treasurer), 403, "FORBIDDEN");
    await expectError(svc.rejectExpense(B, id, ids.treasurer, "no"), 403, "FORBIDDEN");
    await expectError(svc.createCategory(B, ids.treasurer, "X"), 403, "FORBIDDEN");
  });

  it("EXP-DB07 building admin reviews and manages categories, but can't record", async () => {
    await expectError(create(ids.adminB), 403, "FORBIDDEN");
    const { id } = await create();
    await expectError(svc.updatePendingExpense(B, id, ids.adminB, body()), 403, "FORBIDDEN");
    assert.equal((await svc.approveExpense(B, id, ids.adminB)).status, "APPROVED");
    await expectError(svc.createAdjustment(B, id, ids.adminB, { amount: "-1", expenseDate: "2027-03-06", reason: "x" }), 403, "FORBIDDEN");
  });

  it("EXP-DB08 a member with both roles can do both", async () => {
    const { id } = await create(ids.adminA);
    await svc.updatePendingExpense(B, id, ids.adminA, body({ title: "Edited" }));
    const { id: other } = await create(ids.treasurer);
    assert.equal((await svc.approveExpense(B, other, ids.adminA)).status, "APPROVED");
    assert.ok((await svc.createAdjustment(B, other, ids.adminA, { amount: "-1", expenseDate: "2027-03-06", reason: "x" })).id);
    assert.ok((await svc.createCategory(B, ids.adminA, "Roof")).id);
    assert.deepEqual((await svc.listExpenses(B, ids.adminA, {})).permissions, { canView: true, canRecord: true, canReview: true, canManageCategories: true });
  });

  it("EXP-DB09 residents, outsiders and members without a role are refused", async () => {
    await setRoles(ids.treasurer, []);
    for (const user of [ids.resident, ids.outsider, ids.treasurer]) {
      await expectError(svc.listExpenses(B, user, {}), 403, "FORBIDDEN");
      await expectError(svc.listCategories(B, user), 403, "FORBIDDEN");
      await expectError(create(user), 403, "FORBIDDEN");
      await expectError(svc.getExpenseDashboardData(B, MONTH, user), 403, "FORBIDDEN");
    }
  });

  it("EXP-DB10 inactive memberships, users and buildings are refused", async () => {
    await sql("UPDATE building_memberships SET status = 'INACTIVE' WHERE user_id = ?", [ids.treasurer]);
    await expectError(create(), 403, "FORBIDDEN");
    await sql("UPDATE building_memberships SET status = 'ACTIVE'");
    await sql("UPDATE users SET is_active = 0 WHERE id = ?", [ids.treasurer]);
    await expectError(create(), 403, "FORBIDDEN");
    await sql("UPDATE users SET is_active = 1");
    await sql("UPDATE buildings SET is_active = 0 WHERE id = ?", [B]);
    await expectError(create(), 403, "FORBIDDEN");
  });

  it("EXP-DB11 a building without an approved request is refused", async () => {
    await sql("INSERT INTO buildings (id, name, city, area, street) VALUES (90, 'Unapproved', 'a', 'b', 'c')");
    await sql("INSERT INTO building_memberships (id, building_id, user_id) VALUES (90, 90, ?)", [ids.treasurer]);
    await setRoles(ids.treasurer, ["TREASURER"], "90");
    try {
      await expectError(svc.listExpenses("90", ids.treasurer, {}), 403, "FORBIDDEN");
    } finally {
      await sql("DELETE FROM membership_roles WHERE membership_id = 90");
      await sql("DELETE FROM building_memberships WHERE id = 90");
      await sql("DELETE FROM buildings WHERE id = 90");
    }
  });

  it("EXP-DB12 another building's expenses and categories can't be reached by id", async () => {
    const { id } = await create();
    await expectError(svc.getExpenseDetails(ids.otherBuilding, id, ids.outsider), 404, "EXPENSE_NOT_FOUND");
    await expectError(svc.approveExpense(ids.otherBuilding, id, ids.outsider), 404, "EXPENSE_NOT_FOUND");
    await expectError(svc.updateCategory(ids.otherBuilding, category, ids.outsider, { isActive: false }), 404, "CATEGORY_NOT_FOUND");
    await expectError(create(ids.outsider, {}, ids.otherBuilding), 400, "INVALID_CATEGORY");
  });

  it("EXP-DB13 a role removed while the request waits for the building lock is respected", async () => {
    const admin = await adminConnection();
    try {
      await admin.beginTransaction();
      await admin.query("SELECT id FROM buildings WHERE id = ? FOR UPDATE", [B]);
      const waiting = create();
      const refused = expectError(waiting, 403, "FORBIDDEN");
      await new Promise((resolve) => setTimeout(resolve, 300));
      await admin.query("DELETE mr FROM membership_roles mr JOIN building_memberships m ON m.id = mr.membership_id WHERE m.user_id = ? AND m.building_id = ?", [ids.treasurer, B]);
      await admin.commit();
      await refused;
    } finally {
      await admin.end();
    }
    assert.deepEqual(await sql("SELECT id FROM expenses"), []);
  });

  // ---- list, audit and review ----------------------------------------------

  it("EXP-DB14 the list total follows the status filter while the summary keeps every status", async () => {
    await approved("10");
    await create();
    await create();
    const { id } = await create();
    await svc.rejectExpense(B, id, ids.adminB, "Wrong month");
    const list = await svc.listExpenses(B, ids.treasurer, { month: MONTH, status: "PENDING" });
    assert.equal(list.expenses.length, 2);
    assert.equal(list.totalCount, 2);
    assert.deepEqual(list.summary, { approvedTotalCents: "1000", pendingCount: 2, approvedCount: 1, rejectedCount: 1 });
    assert.equal((await svc.listExpenses(B, ids.treasurer, { month: MONTH })).totalCount, 4);
    assert.equal((await svc.listExpenses(B, ids.treasurer, { month: "2027-04" })).totalCount, 0);
  });

  it("EXP-DB15 search text is literal", async () => {
    await create(ids.treasurer, { title: "100% cotton" });
    await create(ids.treasurer, { title: "1000 bolts" });
    assert.equal((await svc.listExpenses(B, ids.treasurer, { search: "100%" })).totalCount, 1);
    assert.equal((await svc.listExpenses(B, ids.treasurer, { search: "_" })).totalCount, 0);
  });

  it("EXP-DB16 every expense mutation is audited in audit_logs", async () => {
    const { id } = await create();
    await svc.updatePendingExpense(B, id, ids.treasurer, body({ amount: "90" }));
    await svc.approveExpense(B, id, ids.adminB);
    const correction = await svc.createAdjustment(B, id, ids.treasurer, { amount: "-5", expenseDate: "2027-03-06", reason: "Discount" });
    await svc.rejectExpense(B, correction.id, ids.adminB, "No receipt");
    const rows = await sql<{ action: string }[]>("SELECT action FROM audit_logs WHERE entity_type = 'EXPENSE' ORDER BY id");
    assert.deepEqual(rows.map((row) => row.action), ["EXPENSE_CREATED", "EXPENSE_UPDATED", "EXPENSE_APPROVED", "EXPENSE_ADJUSTMENT_CREATED", "EXPENSE_ADJUSTMENT_REJECTED"]);
  });

  it("EXP-DB17 two simultaneous approvals: one wins, reviewed expenses are immutable", async () => {
    const { id } = await create();
    const results = await Promise.allSettled([svc.approveExpense(B, id, ids.adminA), svc.approveExpense(B, id, ids.adminB), svc.rejectExpense(B, id, ids.adminB, "x")]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    await expectError(svc.updatePendingExpense(B, id, ids.treasurer, body()), 409, "EXPENSE_IMMUTABLE");
  });

  // ---- time zone -----------------------------------------------------------

  it("EXP-DB18 every pooled connection works in UTC, so created_at and reviewed_at agree", async () => {
    const connections = await Promise.all(Array.from({ length: 4 }, () => pool.getConnection()));
    try {
      for (const connection of connections) {
        const [rows] = await connection.query("SELECT @@session.time_zone AS tz, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) AS skew");
        assert.deepEqual((rows as { tz: string; skew: string }[]).map((r) => ({ tz: r.tz, skew: Number(r.skew) })), [{ tz: "+00:00", skew: 0 }]);
      }
    } finally {
      connections.forEach((connection) => connection.release());
    }
    const started = Date.now();
    const { id } = await create();
    await svc.approveExpense(B, id, ids.adminB);
    const { expense } = await svc.getExpenseDetails(B, id, ids.adminB);
    for (const value of [expense.createdAt, expense.reviewedAt!]) assert.ok(Math.abs(Date.parse(value) - started) < 60_000, value);
  });

  // ---- negative dues -------------------------------------------------------

  async function statement(apartmentId: string, dateFrom: string, dateTo: string) {
    const connection = await pool.getConnection();
    try {
      const opening = await statements.getOpeningBalance(connection, B, apartmentId, dateFrom);
      const transactions = await statements.listStatementTransactions(connection, B, apartmentId, dateFrom, dateTo);
      const closing = await statements.getOpeningBalance(connection, B, apartmentId, dateTo);
      return { transactions, closing, result: ledger.calculateStatementLedger({ openingBalanceCents: opening, transactions }) };
    } finally {
      connection.release();
    }
  }

  async function historicalCorrection(originalId: string, cents: number) {
    await sql(
      `INSERT INTO expenses (building_id, category_id, title, amount_cents, expense_date, billing_month, entry_type, original_expense_id, correction_reason, status, created_by, reviewed_by, reviewed_at)
       SELECT building_id, category_id, 'Old correction', ?, expense_date, billing_month, 'ADJUSTMENT', id, 'Before the limit', 'APPROVED', ?, ?, UTC_TIMESTAMP(3) FROM expenses WHERE id = ?`,
      [cents, ids.treasurer, ids.adminB, originalId],
    );
  }

  async function issueMarch() {
    await sql("DELETE FROM share_version_items");
    await sql("INSERT INTO share_version_items (share_version_id, building_id, apartment_id, share_percentage) VALUES (1, 1, 11, 33.3333), (1, 1, 12, 66.6667)");
    const draft = await dues.createDuesDraft(B, ids.treasurer, { month: MONTH, dueDate: "2027-04-10" });
    return dues.issueDuesBatch(B, draft.id, ids.adminB);
  }

  it("EXP-DB19 older corrections larger than the expense still give a credit that statements can show", async () => {
    // Only possible in data from before the correction limit, so it is inserted directly.
    await historicalCorrection(await approved("100.00"), -13001);

    const batch = await issueMarch();
    assert.equal(batch.batchType, "REGULAR");
    assert.equal(batch.totalCents, "-3001");
    assert.equal(batch.apartments.reduce((sum, row) => sum + BigInt(row.amountCents), BigInt(0)), BigInt(-3001));

    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    for (const apartment of [ids.apt101, ids.apt102]) {
      const { transactions, closing, result } = await statement(apartment, "2026-01-01", tomorrow);
      const credit = transactions.find((row) => row.billingMonth === "2027-03-01");
      assert.equal(credit?.type, "ADJUSTMENT");
      assert.equal(credit?.description, "Credit from expense corrections");
      assert.ok(BigInt(credit!.signedAmountCents) < BigInt(0));
      assert.equal(result.totals.closingBalanceCents, closing);
      assert.equal(BigInt(result.totals.openingBalanceCents) + BigInt(result.totals.totalDebitsCents) - BigInt(result.totals.totalCreditsCents), BigInt(closing));
      const summary = await payments.getOutstandingDues(B, apartment, ids.adminB);
      assert.equal(summary.balanceCents, closing, "payments, statement and dashboard must show one balance");
    }

    const connection = await pool.getConnection();
    try {
      const rows = await financial.getFinancialApartmentBalances(connection, B);
      const position = calculations.calculateBuildingPosition(rows);
      assert.equal(rows.reduce((sum, row) => sum + BigInt(row.balanceCents), BigInt(0)).toString(), position.netReceivableCents);
      const rate = await collection.getCollectionRate(connection, B, { year: 2027, month: 3, billingMonth: "2027-03-01", dateFrom: "2027-03-01", dateToExclusive: "2027-04-01" });
      assert.equal(rate.percentage, null, "a month with only credits has nothing to collect");
    } finally {
      connection.release();
    }
  });

  it("EXP-DB20 bills approved entries once, never pending or rejected ones", async () => {
    await approved("100.00");
    await create(ids.treasurer, { amount: "50" });
    const { id } = await create(ids.treasurer, { amount: "70" });
    await svc.rejectExpense(B, id, ids.adminB, "Duplicate");
    const batch = await issueMarch();
    assert.equal(batch.totalCents, "10000");
    await expectError(dues.createDuesDraft(B, ids.treasurer, { month: MONTH, dueDate: "2027-04-10" }), 409, "DUES_NOT_READY");
    await approved("0.01");
    const draft = await dues.createDuesDraft(B, ids.treasurer, { month: MONTH, dueDate: "2027-04-10" });
    assert.equal(draft.batchType, "SUPPLEMENTAL");
    assert.equal(draft.totalCents, "1");
  });

  it("EXP-DB21 refuses a run whose total does not fit the database", async () => {
    await approved("92233720368547758.07");
    await approved("92233720368547758.07");
    const preview = await dues.previewDues(B, ids.treasurer, MONTH);
    assert.ok(preview.blockers.some((text) => text.includes("larger than the system can bill")));
    await expectError(dues.createDuesDraft(B, ids.treasurer, { month: MONTH, dueDate: "2027-04-10" }), 409, "DUES_NOT_READY");
  });

  // ---- self-approval -------------------------------------------------------

  const approvalAudit = async (id: string) => {
    const rows = await sql<{ actor: string; action: string; metadata: Record<string, unknown> }[]>(
      "SELECT CAST(actor_user_id AS CHAR) AS actor, action, metadata FROM audit_logs WHERE entity_type = 'EXPENSE' AND entity_id = ? AND action LIKE '%APPROVED'", [id]);
    assert.equal(rows.length, 1);
    return rows[0];
  };
  const status = async (id: string) => (await sql<{ status: string }[]>("SELECT status FROM expenses WHERE id = ?", [id]))[0].status;
  const rule = async (id: string, userId: string) => (await svc.getExpenseDetails(B, id, userId)).expense.approvalRule;
  const onlyAdminA = () => setRoles(ids.adminB, ["RESIDENT"]);
  const REASON = { selfApprovalReason: "  I am the only administrator  " };

  it("EXP-DB22 the recorder can't approve while another administrator can, even with a reason", async () => {
    const { id } = await create(ids.adminA);
    await expectError(svc.approveExpense(B, id, ids.adminA), 403, "SELF_APPROVAL_NOT_ALLOWED");
    await expectError(svc.approveExpense(B, id, ids.adminA, REASON), 403, "SELF_APPROVAL_NOT_ALLOWED");
    assert.equal(await status(id), "PENDING");
    assert.equal(await rule(id, ids.adminA), "OTHER_ADMIN_REQUIRED");
    assert.equal(await rule(id, ids.adminB), "ALLOWED");
    assert.equal(await rule(id, ids.treasurer), null);
    await svc.approveExpense(B, id, ids.adminB, { selfApprovalReason: "not needed" });
    const audit = await approvalAudit(id);
    assert.equal(audit.actor, ids.adminB);
    assert.deepEqual([audit.metadata.selfApproval, audit.metadata.selfApprovalReason, audit.metadata.recordedBy], [false, null, ids.adminA]);
  });

  it("EXP-DB23 the only administrator needs a reason, which is audited with their identity", async () => {
    await onlyAdminA();
    const { id } = await create(ids.adminA);
    assert.equal(await rule(id, ids.adminA), "REASON_REQUIRED");
    for (const input of [{}, { selfApprovalReason: null }, { selfApprovalReason: "    " }, { selfApprovalReason: "abcd" }]) {
      await expectError(svc.approveExpense(B, id, ids.adminA, input), 400, "SELF_APPROVAL_REASON_REQUIRED");
    }
    assert.equal(await status(id), "PENDING");
    await svc.approveExpense(B, id, ids.adminA, REASON);
    const audit = await approvalAudit(id);
    assert.equal(audit.action, "EXPENSE_APPROVED");
    assert.equal(audit.actor, ids.adminA);
    assert.deepEqual([audit.metadata.selfApproval, audit.metadata.selfApprovalReason, audit.metadata.recordedBy], [true, "I am the only administrator", ids.adminA]);
  });

  it("EXP-DB24 the same rule applies to corrections", async () => {
    const original = await approved("100");
    const { id } = await svc.createAdjustment(B, original, ids.adminA, { amount: "-10", expenseDate: "2027-03-06", reason: "Discount" });
    await expectError(svc.approveExpense(B, id, ids.adminA, REASON), 403, "SELF_APPROVAL_NOT_ALLOWED");
    await onlyAdminA();
    await expectError(svc.approveExpense(B, id, ids.adminA), 400, "SELF_APPROVAL_REASON_REQUIRED");
    await svc.approveExpense(B, id, ids.adminA, REASON);
    const audit = await approvalAudit(id);
    assert.equal(audit.action, "EXPENSE_ADJUSTMENT_APPROVED");
    assert.deepEqual([audit.metadata.selfApproval, audit.metadata.netBeforeCents, audit.metadata.netAfterCents], [true, "10000", "9000"]);
  });

  it("EXP-DB25 only an active administrator with an active account counts as another approver", async () => {
    const changes = [
      "UPDATE building_memberships SET status = 'INACTIVE' WHERE user_id = 2 AND building_id = 1",
      "UPDATE users SET is_active = 0 WHERE id = 2",
      "DELETE mr FROM membership_roles mr JOIN building_memberships m ON m.id = mr.membership_id JOIN roles r ON r.id = mr.role_id WHERE m.user_id = 2 AND m.building_id = 1 AND r.code = 'BUILDING_ADMIN'",
    ];
    for (const change of changes) {
      const { id } = await create(ids.adminA);
      assert.equal(await rule(id, ids.adminA), "OTHER_ADMIN_REQUIRED");
      await sql(change);
      assert.equal(await rule(id, ids.adminA), "REASON_REQUIRED", change);
      await sql("UPDATE building_memberships SET status = 'ACTIVE'");
      await sql("UPDATE users SET is_active = 1");
      await setRoles(ids.adminB, ["BUILDING_ADMIN"]);
    }
  });

  it("EXP-DB26 editing counts as recording, and two involved administrators don't block each other", async () => {
    await setRoles(ids.adminB, ["BUILDING_ADMIN", "TREASURER"]);
    const { id } = await create(ids.treasurer);
    await svc.updatePendingExpense(B, id, ids.adminA, body({ amount: "9000" }));
    await expectError(svc.approveExpense(B, id, ids.adminA, REASON), 403, "SELF_APPROVAL_NOT_ALLOWED");
    assert.equal(await rule(id, ids.adminB), "ALLOWED");
    await svc.updatePendingExpense(B, id, ids.adminB, body({ amount: "90" }));
    for (const admin of [ids.adminA, ids.adminB]) assert.equal(await rule(id, admin), "REASON_REQUIRED");
    await svc.approveExpense(B, id, ids.adminB, REASON);
    assert.deepEqual((await approvalAudit(id)).metadata.editedBy, [ids.adminA, ids.adminB]);
  });

  it("EXP-DB27 the list reports the same rule, only for pending entries of a reviewer", async () => {
    const { id: own } = await create(ids.adminA);
    const { id: other } = await create(ids.treasurer);
    const done = await approved("5");
    const rules = async (userId: string) => Object.fromEntries((await svc.listExpenses(B, userId, {})).expenses.map((row) => [row.id, row.approvalRule]));
    assert.deepEqual(await rules(ids.adminA), { [own]: "OTHER_ADMIN_REQUIRED", [other]: "ALLOWED", [done]: null });
    assert.deepEqual(await rules(ids.treasurer), { [own]: null, [other]: null, [done]: null });
  });

  it("EXP-DB28 an administrator who becomes active while the approval waits is respected", async () => {
    await onlyAdminA();
    const { id } = await create(ids.adminA);
    const other = await adminConnection();
    try {
      await other.beginTransaction();
      await other.query("SELECT id FROM buildings WHERE id = ? FOR UPDATE", [B]);
      const refused = expectError(svc.approveExpense(B, id, ids.adminA, REASON), 403, "SELF_APPROVAL_NOT_ALLOWED");
      await new Promise((resolve) => setTimeout(resolve, 300));
      await other.query("INSERT INTO membership_roles (membership_id, role_id) SELECT 2, id FROM roles WHERE code = 'BUILDING_ADMIN'");
      await other.commit();
      await refused;
    } finally {
      await other.end();
    }
    assert.equal(await status(id), "PENDING");
  });

  it("EXP-DB29 the recorder may still reject their own entry", async () => {
    const { id } = await create(ids.adminA);
    assert.equal((await svc.rejectExpense(B, id, ids.adminA, "Typed by mistake")).status, "REJECTED");
  });

  // ---- correction limit ----------------------------------------------------

  const correct = (original: string, amount: string) => svc.createAdjustment(B, original, ids.treasurer, { amount, expenseDate: "2027-03-06", reason: "Correction" });
  const net = async (original: string) => (await svc.getExpenseDetails(B, original, ids.adminB)).netAmountCents;

  it("EXP-DB30 a correction may reach exactly zero, not one cent less", async () => {
    const original = await approved("100.00");
    await expectError(correct(original, "-100.01"), 409, "CORRECTION_EXCEEDS_EXPENSE");
    const { id } = await correct(original, "-100.00");
    await svc.approveExpense(B, id, ids.adminB);
    assert.equal(await net(original), "0");
    await expectError(correct(original, "-0.01"), 409, "CORRECTION_EXCEEDS_EXPENSE");
  });

  it("EXP-DB31 uses every approved correction, positive and negative, and ignores the others", async () => {
    const original = await approved("100.00");
    const up = await correct(original, "50.00");
    await expectError(correct(original, "-150.00"), 409, "CORRECTION_EXCEEDS_EXPENSE"); // +50 is only pending
    await svc.approveExpense(B, up.id, ids.adminB);
    const rejected = await correct(original, "-100.00");
    await svc.rejectExpense(B, rejected.id, ids.adminB, "Wrong");
    const down = await correct(original, "-120.00");
    await svc.approveExpense(B, down.id, ids.adminB);
    assert.equal(await net(original), "3000");
    await expectError(correct(original, "-30.01"), 409, "CORRECTION_EXCEEDS_EXPENSE");
    assert.ok((await correct(original, "-30.00")).id);
  });

  it("EXP-DB32 the limit is checked again on approval; the refused correction stays pending and can be rejected", async () => {
    const original = await approved("100.00");
    const first = await correct(original, "-70.00");
    const second = await correct(original, "-70.00");
    await svc.approveExpense(B, first.id, ids.adminB);
    await expectError(svc.approveExpense(B, second.id, ids.adminB), 409, "CORRECTION_EXCEEDS_EXPENSE");
    assert.equal(await status(second.id), "PENDING");
    assert.equal(await net(original), "3000");
    await svc.rejectExpense(B, second.id, ids.adminB, "Too large now");
  });

  it("EXP-DB33 simultaneous approvals can't pass the limit together", async () => {
    const original = await approved("100.00");
    const corrections = [];
    for (let i = 0; i < 5; i += 1) corrections.push((await correct(original, "-40.00")).id);
    const results = await Promise.allSettled(corrections.map((id, i) => svc.approveExpense(B, id, i % 2 ? ids.adminA : ids.adminB)));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 2);
    for (const r of results) if (r.status === "rejected") assert.equal(r.reason.code, "CORRECTION_EXCEEDS_EXPENSE", r.reason.message);
    assert.equal(await net(original), "2000");
  });

  it("EXP-DB34 a pending correction can't be edited past the limit", async () => {
    const original = await approved("100.00");
    const { id } = await correct(original, "-10.00");
    const edit = (amount: string) => svc.updatePendingExpense(B, id, ids.treasurer, body({ title: "Correction", amount }));
    await expectError(edit("-100.01"), 409, "CORRECTION_EXCEEDS_EXPENSE");
    assert.equal((await edit("-100.00")).status, "PENDING");
  });

  it("EXP-DB35 the limit counts the corrected expense only", async () => {
    const small = await approved("10.00");
    await approved("1000.00");
    await expectError(correct(small, "-10.01"), 409, "CORRECTION_EXCEEDS_EXPENSE");
  });

  it("EXP-DB36 correcting billed and paid dues leaves a correct credit, and approved records unchanged", async () => {
    const original = await approved("90.00");
    const march = await issueMarch();
    const share = march.apartments.find((row) => row.apartmentId === ids.apt101)!;
    const before = BigInt((await payments.getOutstandingDues(B, ids.apt101, ids.adminB)).balanceCents);
    // Settle the whole apartment, so the correction can only become a credit.
    const { payment } = await payments.recordPayment(B, ids.treasurer, {
      apartmentId: ids.apt101, amountCents: before.toString(), paymentDate: "2026-12-10", paymentMethod: "CASH", allocationMode: "FIFO", idempotencyKey: "5b8f7c9e-3a1d-4c2b-9e8f-1a2b3c4d5e6f",
    });
    await payments.approvePayment(B, payment.id, ids.adminB, { confirm: true });
    const frozen = await sql("SELECT * FROM expenses WHERE id = ?", [original]);

    const { id } = await correct(original, "-90.00");
    await svc.approveExpense(B, id, ids.adminB);
    const draft = await dues.createDuesDraft(B, ids.treasurer, { month: MONTH, dueDate: "2027-04-10" });
    const credit = await dues.issueDuesBatch(B, draft.id, ids.adminB);
    assert.deepEqual([credit.batchType, credit.totalCents], ["SUPPLEMENTAL", "-9000"]);

    const summary = await payments.getOutstandingDues(B, ids.apt101, ids.adminB);
    assert.equal(summary.balanceCents, (-BigInt(share.amountCents)).toString());
    assert.equal(summary.settlementStatus, "CREDIT");
    assert.equal(summary.payableCents, "0");
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const { closing, result } = await statement(ids.apt101, "2026-01-01", tomorrow);
    assert.equal(closing, summary.balanceCents);
    assert.equal(result.totals.closingBalanceCents, closing);
    assert.deepEqual(await sql("SELECT * FROM expenses WHERE id = ?", [original]), frozen);
    const db = await adminConnection();
    try {
      await db.query("SET FOREIGN_KEY_CHECKS = 0; TRUNCATE payment_allocations; TRUNCATE payments; SET FOREIGN_KEY_CHECKS = 1;");
    } finally {
      await db.end();
    }
  });

  it("EXP-DB37 the read-only check finds older expenses below zero; they are kept and can be corrected upwards", async () => {
    const query = readFileSync(path.resolve(import.meta.dirname, "../../database/checks/expense_net_below_zero.sql"), "utf8");
    const healthy = await approved("10");
    const pending = await correct(healthy, "-10");
    assert.ok(pending.id);
    assert.deepEqual(await sql(query), []);
    const old = await approved("100");
    await historicalCorrection(old, -15000);
    const rows = await sql<{ expense_id: string; net_cents: string }[]>(query);
    assert.deepEqual(rows.map((row) => [String(row.expense_id), String(row.net_cents)]), [[old, "-5000"]]);
    await expectError(correct(old, "-0.01"), 409, "CORRECTION_EXCEEDS_EXPENSE");
    const { id } = await correct(old, "20");
    await svc.approveExpense(B, id, ids.adminB);
    assert.equal(await net(old), "-3000");
  });
});
