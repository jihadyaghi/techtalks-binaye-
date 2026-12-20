// Monthly Dues Calculation & Issuance (BIN-17).
//
// Flow: Treasurer previews a billing month -> creates a DRAFT -> Building Admin ISSUES or REJECTS it.
//  * Only APPROVED expenses (and signed ADJUSTMENT entries) of that billing month that no DRAFT/ISSUED
//    run has billed yet are included. An expense can be billed once (uq_dues_expense_billed_once).
//  * Shares come from the approved share version that applies to the billing month and must total
//    exactly 100.0000%. Percentages and amounts are copied into the run, so history never changes.
//  * Amounts are integer cents split with the Largest Remainder Method (./allocation.ts).
//  * Every write runs in one transaction that locks the building row (the same lock the expense and
//    share services take), so two people can't bill the same expenses at the same time.
import "server-only";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { buildingFinanceLock } from "@/lib/buildings/locks";
import { NamedLockTimeoutError, withTransaction } from "@/lib/database/transaction";
import { requirePathId } from "@/lib/http";
import {
  AllocationError,
  allocateByLargestRemainder,
  formatShareUnits,
  parseCents,
  parseShareUnits,
  sumCents,
  type Allocation,
  type ShareInput,
} from "./allocation";
import { DuesError } from "./errors";
import { requireDuesPermission } from "./permissions";
import type {
  ApartmentDueLine,
  DuesBatchDetail,
  DuesBatchStatus,
  DuesBatchSummary,
  DuesBatchType,
  DuesExpenseLine,
  DuesPermissions,
  DuesPreview,
  ShareVersionRef,
} from "./types";

const MAX_NOTES_LENGTH = 1000;
const MAX_REASON_LENGTH = 2000;
const MYSQL_DUPLICATE_ENTRY = 1062;
const MAX_TOTAL_CENTS = BigInt("9223372036854775807"); // signed BIGINT, the type of dues_batches.total_cents

// ---------------------------------------------------------------------------
// Input parsing
// ---------------------------------------------------------------------------

/** "2027-01" (or "2027-01-01") -> "2027-01-01" */
export function parseBillingMonth(value: unknown): string {
  if (typeof value !== "string") {
    throw new DuesError(400, "Choose a billing month.", "INVALID_MONTH", undefined, { month: "Choose a billing month." });
  }
  const match = /^(\d{4})-(0[1-9]|1[0-2])(?:-01)?$/.exec(value.trim());
  if (!match || Number(match[1]) < 2000 || Number(match[1]) > 2999) {
    throw new DuesError(400, "Choose a valid billing month (YYYY-MM).", "INVALID_MONTH", undefined, { month: "Choose a valid billing month." });
  }
  return `${match[1]}-${match[2]}-01`;
}

function parseDueDate(value: unknown, billingMonth: string): string {
  const fieldError = (message: string) => new DuesError(400, message, "INVALID_DUE_DATE", undefined, { dueDate: message });
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw fieldError("Choose a valid due date.");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw fieldError("Choose a valid due date.");
  if (value < billingMonth) throw fieldError("The due date can't be before the billing month starts.");
  const latest = new Date(`${billingMonth}T00:00:00.000Z`);
  latest.setUTCFullYear(latest.getUTCFullYear() + 1);
  if (date > latest) throw fieldError("The due date must be within a year of the billing month.");
  return value;
}

function parseOptionalText(value: unknown, max: number, field: string, label: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw new DuesError(400, `${label} must be text.`, "INVALID_INPUT", undefined, { [field]: `${label} must be text.` });
  const text = value.trim();
  if (text.length > max) {
    throw new DuesError(400, `${label} can be at most ${max} characters.`, "INVALID_INPUT", undefined, { [field]: `At most ${max} characters.` });
  }
  return text || null;
}

function parseExpectedExpenseIds(value: unknown): string[] | null {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.length > 5000 || !value.every((id) => typeof id === "string" && /^[1-9]\d{0,19}$/.test(id))) {
    throw new DuesError(400, "expectedExpenseIds must be a list of expense ids.", "INVALID_INPUT");
  }
  return [...new Set(value as string[])].sort();
}

// ---------------------------------------------------------------------------
// Database helpers
// ---------------------------------------------------------------------------

async function withConnection<T>(work: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection();
  try {
    return await work(connection);
  } finally {
    connection.release();
  }
}

async function readBuilding(connection: PoolConnection, buildingId: string, lock: boolean): Promise<{ currencyCode: string }> {
  const [rows] = await connection.execute<(RowDataPacket & { currency_code: string })[]>(
    `SELECT currency_code FROM buildings WHERE id = ? AND is_active = 1${lock ? " FOR UPDATE" : ""}`,
    [buildingId],
  );
  if (!rows[0]) throw new DuesError(404, "Building not found.", "BUILDING_NOT_FOUND");
  return { currencyCode: rows[0].currency_code };
}

type ExpenseRow = RowDataPacket & {
  id: string;
  title: string;
  category_name: string;
  entry_type: "EXPENSE" | "ADJUSTMENT";
  original_expense_id: string | null;
  expense_date: string;
  amount_cents: string;
};

function mapExpense(row: ExpenseRow): DuesExpenseLine {
  return {
    expenseId: String(row.id),
    title: row.title,
    categoryName: row.category_name,
    entryType: row.entry_type,
    originalExpenseId: row.original_expense_id ? String(row.original_expense_id) : null,
    expenseDate: row.expense_date,
    amountCents: String(row.amount_cents),
  };
}

/** Approved expense entries of the month that no DRAFT/ISSUED run has billed yet. */
async function loadUnbilledExpenses(connection: PoolConnection, buildingId: string, billingMonth: string): Promise<DuesExpenseLine[]> {
  const [rows] = await connection.execute<ExpenseRow[]>(
    `SELECT e.id, e.title, c.name AS category_name, e.entry_type, e.original_expense_id,
            DATE_FORMAT(e.expense_date, '%Y-%m-%d') AS expense_date,
            CAST(e.amount_cents AS CHAR) AS amount_cents
       FROM expenses e
       JOIN expense_categories c ON c.id = e.category_id AND c.building_id = e.building_id
       LEFT JOIN dues_batch_expenses billed ON billed.billed_expense_id = e.id
      WHERE e.building_id = ?
        AND e.billing_month = ?
        AND e.status = 'APPROVED'
        AND billed.id IS NULL
      ORDER BY e.id`,
    [buildingId, billingMonth],
  );
  return rows.map(mapExpense);
}

/** The latest APPROVED share version effective on or before the billing month, with its apartments. */
async function loadApplicableShares(
  connection: PoolConnection,
  buildingId: string,
  billingMonth: string,
): Promise<{ version: ShareVersionRef; shares: ShareInput[] } | null> {
  const [versions] = await connection.execute<(RowDataPacket & { id: string; version_number: number; effective_from: string })[]>(
    `SELECT id, version_number, DATE_FORMAT(effective_from, '%Y-%m-%d') AS effective_from
       FROM share_versions
      WHERE building_id = ? AND status = 'APPROVED' AND effective_from <= ?
      ORDER BY effective_from DESC, version_number DESC
      LIMIT 1`,
    [buildingId, billingMonth],
  );
  const version = versions[0];
  if (!version) return null;

  const [items] = await connection.execute<(RowDataPacket & { apartment_id: string; apartment_number: string; share_percentage: string })[]>(
    `SELECT i.apartment_id, a.apartment_number, CAST(i.share_percentage AS CHAR) AS share_percentage
       FROM share_version_items i
       JOIN apartments a ON a.id = i.apartment_id AND a.building_id = i.building_id
      WHERE i.share_version_id = ? AND i.building_id = ?`,
    [version.id, buildingId],
  );

  const shares = items.map((item) => {
    const units = parseShareUnits(String(item.share_percentage));
    if (units === null) {
      throw new DuesError(409, `Apartment ${item.apartment_number} has an invalid share percentage.`, "SHARES_INVALID");
    }
    return { apartmentId: String(item.apartment_id), apartmentNumber: item.apartment_number, shareUnits: units };
  });

  return {
    version: { id: String(version.id), versionNumber: Number(version.version_number), effectiveFrom: version.effective_from },
    shares,
  };
}

/** "2027-01" -> "January 2027" (for messages). */
function monthName(value: string): string {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function sortByApartment<T extends { apartmentNumber: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.apartmentNumber.localeCompare(b.apartmentNumber, "en", { numeric: true, sensitivity: "base" }));
}

function toLine(allocation: Allocation): ApartmentDueLine {
  return {
    apartmentId: allocation.apartmentId,
    apartmentNumber: allocation.apartmentNumber,
    sharePercentage: formatShareUnits(allocation.shareUnits),
    amountCents: allocation.amountCents.toString(),
  };
}

type Run = {
  billingMonth: string;
  batchType: DuesBatchType;
  openDraftId: string | null;
  expenses: DuesExpenseLine[];
  expenseTotalCents: bigint;
  shareVersion: ShareVersionRef | null;
  allocations: Allocation[];
  blockers: string[];
};

/** Everything a dues run for this month would contain right now. Used by preview and by draft creation. */
async function computeRun(connection: PoolConnection, buildingId: string, billingMonth: string): Promise<Run> {
  const blockers: string[] = [];

  const [drafts] = await connection.execute<(RowDataPacket & { id: string; billing_month: string })[]>(
    "SELECT id, DATE_FORMAT(billing_month, '%Y-%m') AS billing_month FROM dues_batches WHERE building_id = ? AND status = 'DRAFT' LIMIT 1",
    [buildingId],
  );
  const openDraftId = drafts[0] ? String(drafts[0].id) : null;
  if (drafts[0]) {
    blockers.push(`A dues draft for ${monthName(drafts[0].billing_month)} is waiting for the building administrator. It must be issued or rejected first.`);
  }

  const [issued] = await connection.execute<RowDataPacket[]>(
    "SELECT 1 FROM dues_batches WHERE building_id = ? AND billing_month = ? AND status = 'ISSUED' LIMIT 1",
    [buildingId, billingMonth],
  );
  const batchType: DuesBatchType = issued.length > 0 ? "SUPPLEMENTAL" : "REGULAR";

  const expenses = await loadUnbilledExpenses(connection, buildingId, billingMonth);
  const expenseTotalCents = sumCents(expenses.map((expense) => parseCents(expense.amountCents)));
  if (expenses.length === 0) {
    blockers.push(
      batchType === "SUPPLEMENTAL"
        ? "Every approved expense for this month has already been billed. New approved expenses or adjustments will appear here."
        : "There are no approved, unbilled expenses for this month.",
    );
  }

  if (expenseTotalCents > MAX_TOTAL_CENTS || expenseTotalCents < -MAX_TOTAL_CENTS) {
    blockers.push("The total of this month's expenses is larger than the system can bill. Check the recorded amounts.");
  }

  const applicable = await loadApplicableShares(connection, buildingId, billingMonth);
  let allocations: Allocation[] = [];
  if (!applicable) {
    blockers.push("No approved apartment share version applies to this month. Approve a share version first.");
  } else {
    try {
      allocations = allocateByLargestRemainder(expenseTotalCents, applicable.shares);
    } catch (error) {
      if (!(error instanceof AllocationError)) throw error;
      blockers.push(error.message);
    }
  }

  return {
    billingMonth,
    batchType,
    openDraftId,
    expenses,
    expenseTotalCents,
    shareVersion: applicable?.version ?? null,
    allocations: sortByApartment(allocations),
    blockers,
  };
}

// ---------------------------------------------------------------------------
// Batch reads
// ---------------------------------------------------------------------------

const BATCH_SELECT = `
  SELECT b.id, DATE_FORMAT(b.billing_month, '%Y-%m-%d') AS billing_month, b.sequence_number, b.batch_type, b.status,
         CAST(b.total_cents AS CHAR) AS total_cents, b.expense_count, b.apartment_count,
         DATE_FORMAT(b.due_date, '%Y-%m-%d') AS due_date, b.notes,
         sv.id AS share_version_id, sv.version_number, DATE_FORMAT(sv.effective_from, '%Y-%m-%d') AS share_effective_from,
         creator.name AS created_by_name, DATE_FORMAT(b.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at,
         issuer.name AS issued_by_name, DATE_FORMAT(b.issued_at, '%Y-%m-%dT%H:%i:%sZ') AS issued_at,
         rejecter.name AS rejected_by_name, DATE_FORMAT(b.rejected_at, '%Y-%m-%dT%H:%i:%sZ') AS rejected_at,
         b.rejection_reason
    FROM dues_batches b
    JOIN share_versions sv ON sv.id = b.share_version_id AND sv.building_id = b.building_id
    JOIN users creator ON creator.id = b.created_by
    LEFT JOIN users issuer ON issuer.id = b.issued_by
    LEFT JOIN users rejecter ON rejecter.id = b.rejected_by`;

type BatchRow = RowDataPacket & {
  id: string;
  billing_month: string;
  sequence_number: number;
  batch_type: DuesBatchType;
  status: DuesBatchStatus;
  total_cents: string;
  expense_count: number;
  apartment_count: number;
  due_date: string;
  notes: string | null;
  share_version_id: string;
  version_number: number;
  share_effective_from: string;
  created_by_name: string;
  created_at: string;
  issued_by_name: string | null;
  issued_at: string | null;
  rejected_by_name: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
};

function mapBatch(row: BatchRow): DuesBatchSummary {
  return {
    id: String(row.id),
    billingMonth: row.billing_month,
    sequenceNumber: Number(row.sequence_number),
    batchType: row.batch_type,
    status: row.status,
    totalCents: String(row.total_cents),
    expenseCount: Number(row.expense_count),
    apartmentCount: Number(row.apartment_count),
    dueDate: row.due_date,
    shareVersion: { id: String(row.share_version_id), versionNumber: Number(row.version_number), effectiveFrom: row.share_effective_from },
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    issuedByName: row.issued_by_name,
    issuedAt: row.issued_at,
    rejectedByName: row.rejected_by_name,
    rejectedAt: row.rejected_at,
    rejectionReason: row.rejection_reason,
  };
}

async function readBatchDetail(connection: PoolConnection, buildingId: string, batchId: string, currencyCode: string): Promise<DuesBatchDetail> {
  const [rows] = await connection.execute<BatchRow[]>(`${BATCH_SELECT} WHERE b.id = ? AND b.building_id = ?`, [batchId, buildingId]);
  if (!rows[0]) throw new DuesError(404, "Dues run not found.", "DUES_BATCH_NOT_FOUND");

  const [expenseRows] = await connection.execute<ExpenseRow[]>(
    `SELECT e.id, e.title, c.name AS category_name, e.entry_type, e.original_expense_id,
            DATE_FORMAT(e.expense_date, '%Y-%m-%d') AS expense_date,
            CAST(be.amount_cents AS CHAR) AS amount_cents
       FROM dues_batch_expenses be
       JOIN expenses e ON e.id = be.expense_id AND e.building_id = be.building_id
       JOIN expense_categories c ON c.id = e.category_id AND c.building_id = e.building_id
      WHERE be.batch_id = ? AND be.building_id = ?
      ORDER BY e.id`,
    [batchId, buildingId],
  );

  const [dueRows] = await connection.execute<
    (RowDataPacket & { id: string; apartment_id: string; apartment_number: string; share_percentage: string; amount_cents: string })[]
  >(
    `SELECT id, apartment_id, apartment_number, CAST(share_percentage AS CHAR) AS share_percentage, CAST(amount_cents AS CHAR) AS amount_cents
       FROM apartment_dues
      WHERE batch_id = ? AND building_id = ?`,
    [batchId, buildingId],
  );

  const batch = mapBatch(rows[0]);
  const expenses = expenseRows.map(mapExpense);
  const apartments = sortByApartment(
    dueRows.map((row) => ({
      id: String(row.id),
      apartmentId: String(row.apartment_id),
      apartmentNumber: row.apartment_number,
      sharePercentage: String(row.share_percentage),
      amountCents: String(row.amount_cents),
    })),
  );
  const total = parseCents(batch.totalCents);
  const reconciles =
    sumCents(expenses.map((line) => parseCents(line.amountCents))) === total &&
    sumCents(apartments.map((line) => parseCents(line.amountCents))) === total;

  return { ...batch, currencyCode, notes: rows[0].notes, expenses, apartments, reconciles };
}

// ---------------------------------------------------------------------------
// Public service API (called by the route handlers)
// ---------------------------------------------------------------------------

export async function listDuesBatches(
  buildingId: string,
  userId: string,
  month?: string | null,
): Promise<{ permissions: DuesPermissions; currencyCode: string; batches: DuesBatchSummary[] }> {
  requirePathId(buildingId, "Building");
  const billingMonth = month ? parseBillingMonth(month) : null;
  return withConnection(async (connection) => {
    const permissions = await requireDuesPermission(connection, userId, buildingId, "canView");
    const { currencyCode } = await readBuilding(connection, buildingId, false);
    const [rows] = await connection.execute<BatchRow[]>(
      `${BATCH_SELECT}
        WHERE b.building_id = ? ${billingMonth ? "AND b.billing_month = ?" : ""}
        ORDER BY b.billing_month DESC, b.sequence_number DESC
        LIMIT 500`,
      billingMonth ? [buildingId, billingMonth] : [buildingId],
    );
    return { permissions, currencyCode, batches: rows.map(mapBatch) };
  });
}

export async function previewDues(buildingId: string, userId: string, month: unknown): Promise<DuesPreview> {
  requirePathId(buildingId, "Building");
  const billingMonth = parseBillingMonth(month);
  return withConnection(async (connection) => {
    await requireDuesPermission(connection, userId, buildingId, "canView");
    const { currencyCode } = await readBuilding(connection, buildingId, false);
    const run = await computeRun(connection, buildingId, billingMonth);
    const allocatedTotal = sumCents(run.allocations.map((row) => row.amountCents));
    return {
      billingMonth,
      currencyCode,
      batchType: run.batchType,
      shareVersion: run.shareVersion,
      expenses: run.expenses,
      expenseTotalCents: run.expenseTotalCents.toString(),
      allocations: run.allocations.map(toLine),
      allocatedTotalCents: allocatedTotal.toString(),
      reconciles: run.expenses.length > 0 && run.allocations.length > 0 && allocatedTotal === run.expenseTotalCents,
      openDraftId: run.openDraftId,
      blockers: run.blockers,
    };
  });
}

export async function getDuesBatch(
  buildingId: string,
  batchId: string,
  userId: string,
): Promise<{ permissions: DuesPermissions; batch: DuesBatchDetail }> {
  requirePathId(buildingId, "Building");
  requirePathId(batchId, "Dues run");
  return withConnection(async (connection) => {
    const permissions = await requireDuesPermission(connection, userId, buildingId, "canView");
    const { currencyCode } = await readBuilding(connection, buildingId, false);
    return { permissions, batch: await readBatchDetail(connection, buildingId, batchId, currencyCode) };
  });
}

/** Treasurer: freeze the current preview into a DRAFT run. */
export async function createDuesDraft(buildingId: string, userId: string, body: unknown): Promise<DuesBatchDetail> {
  requirePathId(buildingId, "Building");
  const input = (body ?? {}) as Record<string, unknown>;
  const billingMonth = parseBillingMonth(input.month);
  const dueDate = parseDueDate(input.dueDate, billingMonth);
  const notes = parseOptionalText(input.notes, MAX_NOTES_LENGTH, "notes", "Notes");
  const expectedExpenseIds = parseExpectedExpenseIds(input.expectedExpenseIds);

  try {
    return await withTransaction(async (connection) => {
      await requireDuesPermission(connection, userId, buildingId, "canGenerate");
      const { currencyCode } = await readBuilding(connection, buildingId, true); // locks the building
      // Checked again under the lock, so a role removed while this request waited is respected.
      await requireDuesPermission(connection, userId, buildingId, "canGenerate", true);

      const run = await computeRun(connection, buildingId, billingMonth);
      if (run.blockers.length > 0 || !run.shareVersion) {
        throw new DuesError(409, run.blockers[0] ?? "Dues can't be generated for this month.", "DUES_NOT_READY", { blockers: run.blockers });
      }
      if (expectedExpenseIds) {
        const current = run.expenses.map((expense) => expense.expenseId).sort();
        if (current.join(",") !== expectedExpenseIds.join(",")) {
          throw new DuesError(409, "The approved expenses for this month changed since your preview. Review the new preview and try again.", "PREVIEW_OUTDATED");
        }
      }

      const [sequenceRows] = await connection.execute<(RowDataPacket & { next_sequence: number })[]>(
        "SELECT COALESCE(MAX(sequence_number), 0) + 1 AS next_sequence FROM dues_batches WHERE building_id = ? AND billing_month = ?",
        [buildingId, billingMonth],
      );

      const [insert] = await connection.execute<ResultSetHeader>(
        `INSERT INTO dues_batches
           (building_id, billing_month, sequence_number, batch_type, status, share_version_id, total_cents,
            expense_count, apartment_count, due_date, notes, created_by, created_at)
         VALUES (?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3))`,
        [
          buildingId,
          billingMonth,
          Number(sequenceRows[0].next_sequence),
          run.batchType,
          run.shareVersion.id,
          run.expenseTotalCents.toString(),
          run.expenses.length,
          run.allocations.length,
          dueDate,
          notes,
          userId,
        ],
      );
      const batchId = String(insert.insertId);

      await connection.query(
        "INSERT INTO dues_batch_expenses (batch_id, building_id, expense_id, amount_cents, billed_expense_id) VALUES ?",
        [run.expenses.map((expense) => [batchId, buildingId, expense.expenseId, expense.amountCents, expense.expenseId])],
      );
      await connection.query(
        "INSERT INTO apartment_dues (batch_id, building_id, apartment_id, apartment_number, share_percentage, amount_cents) VALUES ?",
        [
          run.allocations.map((row) => [
            batchId,
            buildingId,
            row.apartmentId,
            row.apartmentNumber,
            formatShareUnits(row.shareUnits),
            row.amountCents.toString(),
          ]),
        ],
      );

      await createAuditLog(connection, {
        actorUserId: userId,
        buildingId,
        action: "DUES_DRAFT_CREATED",
        entityType: "dues_batch",
        entityId: batchId,
        metadata: {
          billingMonth,
          batchType: run.batchType,
          totalCents: run.expenseTotalCents.toString(),
          expenseIds: run.expenses.map((expense) => expense.expenseId),
          shareVersionId: run.shareVersion.id,
        },
      });

      return readBatchDetail(connection, buildingId, batchId, currencyCode);
    });
  } catch (error) {
    // Unique keys are the last line of defence against a concurrent duplicate.
    if ((error as { errno?: number }).errno === MYSQL_DUPLICATE_ENTRY) {
      throw new DuesError(409, "Another dues run was created for these expenses at the same time. Refresh and try again.", "DUES_CONFLICT");
    }
    throw error;
  }
}

async function lockDraft(connection: PoolConnection, buildingId: string, batchId: string) {
  const [rows] = await connection.execute<
    (RowDataPacket & { id: string; status: DuesBatchStatus; total_cents: string; share_version_id: string; billing_month: string; batch_type: DuesBatchType })[]
  >(
    `SELECT id, status, CAST(total_cents AS CHAR) AS total_cents, share_version_id,
            DATE_FORMAT(billing_month, '%Y-%m-%d') AS billing_month, batch_type
       FROM dues_batches WHERE id = ? AND building_id = ? FOR UPDATE`,
    [batchId, buildingId],
  );
  const batch = rows[0];
  if (!batch) throw new DuesError(404, "Dues run not found.", "DUES_BATCH_NOT_FOUND");
  if (batch.status === "ISSUED") throw new DuesError(409, "This dues run is already issued. Issued dues can't be changed.", "DUES_ALREADY_ISSUED");
  if (batch.status === "REJECTED") throw new DuesError(409, "This dues run was rejected. Generate a new draft instead.", "DUES_ALREADY_REJECTED");
  return batch;
}

/**
 * Issuing changes confirmed balances, so it holds the same per-building finance lock as payment approvals:
 * a payment can't be approved against a balance that this run is changing at the same moment.
 */
async function withFinanceLock<T>(buildingId: string, operation: (connection: PoolConnection) => Promise<T>): Promise<T> {
  try {
    return await withTransaction(operation, { lock: buildingFinanceLock(buildingId) });
  } catch (error) {
    if (error instanceof NamedLockTimeoutError) {
      throw new DuesError(409, "Another financial action in this building is in progress. Please try again in a moment.", "FINANCE_BUSY");
    }
    throw error;
  }
}

/** Building Admin: issue a draft. After this the run is final and visible to Payment Management. */
export async function issueDuesBatch(buildingId: string, batchId: string, userId: string): Promise<DuesBatchDetail> {
  requirePathId(buildingId, "Building");
  requirePathId(batchId, "Dues run");
  return withFinanceLock(buildingId, async (connection) => {
    await requireDuesPermission(connection, userId, buildingId, "canReview");
    const { currencyCode } = await readBuilding(connection, buildingId, true);
    await requireDuesPermission(connection, userId, buildingId, "canReview", true);
    const batch = await lockDraft(connection, buildingId, batchId);

    // Re-check what was frozen in the draft before making it final.
    const [versions] = await connection.execute<RowDataPacket[]>(
      "SELECT 1 FROM share_versions WHERE id = ? AND building_id = ? AND status = 'APPROVED'",
      [batch.share_version_id, buildingId],
    );
    if (versions.length === 0) throw new DuesError(409, "The share version used by this draft is no longer approved.", "SHARES_CHANGED");

    const [lines] = await connection.execute<(RowDataPacket & { status: string; frozen: string; current: string; billed: string | null })[]>(
      `SELECT e.status, CAST(be.amount_cents AS CHAR) AS frozen, CAST(e.amount_cents AS CHAR) AS current, be.billed_expense_id AS billed
         FROM dues_batch_expenses be
         JOIN expenses e ON e.id = be.expense_id AND e.building_id = be.building_id
        WHERE be.batch_id = ? AND be.building_id = ?`,
      [batchId, buildingId],
    );
    if (lines.some((line) => line.status !== "APPROVED" || line.frozen !== line.current || line.billed === null)) {
      throw new DuesError(409, "An expense in this draft changed after it was generated. Reject the draft and generate a new one.", "EXPENSES_CHANGED");
    }

    const [dues] = await connection.execute<(RowDataPacket & { amount_cents: string })[]>(
      "SELECT CAST(amount_cents AS CHAR) AS amount_cents FROM apartment_dues WHERE batch_id = ? AND building_id = ?",
      [batchId, buildingId],
    );
    const total = parseCents(batch.total_cents);
    if (
      sumCents(lines.map((line) => parseCents(line.frozen))) !== total ||
      sumCents(dues.map((row) => parseCents(row.amount_cents))) !== total
    ) {
      throw new DuesError(409, "This draft doesn't reconcile with its expenses. Reject it and generate a new one.", "DUES_NOT_RECONCILED");
    }

    const [update] = await connection.execute<ResultSetHeader>(
      "UPDATE dues_batches SET status = 'ISSUED', issued_by = ?, issued_at = UTC_TIMESTAMP(3) WHERE id = ? AND building_id = ? AND status = 'DRAFT'",
      [userId, batchId, buildingId],
    );
    if (update.affectedRows !== 1) throw new DuesError(409, "This dues run changed while you were reviewing it. Refresh and try again.", "DUES_CONFLICT");

    await createAuditLog(connection, {
      actorUserId: userId,
      buildingId,
      action: "DUES_ISSUED",
      entityType: "dues_batch",
      entityId: batchId,
      metadata: { billingMonth: batch.billing_month, batchType: batch.batch_type, totalCents: batch.total_cents, apartmentCount: dues.length },
    });

    return readBatchDetail(connection, buildingId, batchId, currencyCode);
  });
}

/** Building Admin: reject a draft. Its expenses become billable again. */
export async function rejectDuesBatch(buildingId: string, batchId: string, userId: string, body: unknown): Promise<DuesBatchDetail> {
  requirePathId(buildingId, "Building");
  requirePathId(batchId, "Dues run");
  const reason = parseOptionalText((body as Record<string, unknown> | null)?.reason, MAX_REASON_LENGTH, "reason", "Reason");
  if (!reason) {
    throw new DuesError(400, "Enter a reason for rejecting this draft.", "REJECTION_REASON_REQUIRED", undefined, { reason: "A reason is required." });
  }
  return withTransaction(async (connection) => {
    await requireDuesPermission(connection, userId, buildingId, "canReview");
    const { currencyCode } = await readBuilding(connection, buildingId, true);
    await requireDuesPermission(connection, userId, buildingId, "canReview", true);
    const batch = await lockDraft(connection, buildingId, batchId);

    const [update] = await connection.execute<ResultSetHeader>(
      `UPDATE dues_batches SET status = 'REJECTED', rejected_by = ?, rejected_at = UTC_TIMESTAMP(3), rejection_reason = ?
        WHERE id = ? AND building_id = ? AND status = 'DRAFT'`,
      [userId, reason, batchId, buildingId],
    );
    if (update.affectedRows !== 1) throw new DuesError(409, "This dues run changed while you were reviewing it. Refresh and try again.", "DUES_CONFLICT");

    await connection.execute("UPDATE dues_batch_expenses SET billed_expense_id = NULL WHERE batch_id = ? AND building_id = ?", [batchId, buildingId]);

    await createAuditLog(connection, {
      actorUserId: userId,
      buildingId,
      action: "DUES_REJECTED",
      entityType: "dues_batch",
      entityId: batchId,
      metadata: { billingMonth: batch.billing_month, totalCents: batch.total_cents, reason },
    });

    return readBatchDetail(connection, buildingId, batchId, currencyCode);
  });
}
