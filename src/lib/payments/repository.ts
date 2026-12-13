// Payment data access (BIN-18). Parameterized SQL only; every query is scoped by building_id
// (and apartment_id where it applies). Functions take the caller's connection so they can run
// inside one transaction with row locks.
import "server-only";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { DueAllocationTotals, IssuedDueRecord } from "./balance";
import { toCents, ZERO } from "./money";
import type {
  AllocationLine,
  PaymentEntryType,
  PaymentLedgerEntry,
  PaymentListFilters,
  PaymentMethod,
  PaymentStatus,
  PaymentSummary,
} from "./types";

const ISO = "%Y-%m-%dT%H:%i:%s.%fZ";

// ---------------------------------------------------------------------------
// Buildings and apartments
// ---------------------------------------------------------------------------

export async function getBuildingCurrency(connection: PoolConnection, buildingId: string): Promise<string> {
  const [rows] = await connection.execute<(RowDataPacket & { currency_code: string })[]>(
    "SELECT currency_code FROM buildings WHERE id = ?",
    [buildingId],
  );
  return rows[0]?.currency_code ?? "USD";
}

export type ApartmentRef = { id: string; apartmentNumber: string; status: string };

export async function getApartment(connection: PoolConnection, buildingId: string, apartmentId: string, forUpdate = false): Promise<ApartmentRef | null> {
  const [rows] = await connection.execute<(RowDataPacket & { id: string; apartment_number: string; status: string })[]>(
    `SELECT CAST(id AS CHAR) AS id, apartment_number, status
       FROM apartments
      WHERE id = ? AND building_id = ?
      ${forUpdate ? "FOR UPDATE" : ""}`,
    [apartmentId, buildingId],
  );
  return rows[0] ? { id: rows[0].id, apartmentNumber: rows[0].apartment_number, status: rows[0].status } : null;
}

export async function listApartmentOptions(connection: PoolConnection, buildingId: string): Promise<ApartmentRef[]> {
  const [rows] = await connection.execute<(RowDataPacket & { id: string; apartment_number: string; status: string })[]>(
    `SELECT CAST(id AS CHAR) AS id, apartment_number, status
       FROM apartments
      WHERE building_id = ?
      ORDER BY CAST(apartment_number AS UNSIGNED), apartment_number`,
    [buildingId],
  );
  return rows.map((row) => ({ id: row.id, apartmentNumber: row.apartment_number, status: row.status }));
}

// ---------------------------------------------------------------------------
// Issued dues (Task 02 tables) and allocation totals
// ---------------------------------------------------------------------------

type DueRow = RowDataPacket & {
  apartment_due_id: string;
  batch_id: string;
  billing_month: string;
  batch_type: string;
  issued_at: string;
  due_date: string;
  amount_cents: string;
  expense_titles: string | null;
};

/** ISSUED dues of one apartment. With forUpdate the due rows are locked for the transaction. */
export async function listIssuedDues(connection: PoolConnection, buildingId: string, apartmentId: string, forUpdate = false): Promise<IssuedDueRecord[]> {
  const [rows] = await connection.execute<DueRow[]>(
    `SELECT CAST(d.id AS CHAR) AS apartment_due_id,
            CAST(d.batch_id AS CHAR) AS batch_id,
            DATE_FORMAT(b.billing_month, '%Y-%m-%d') AS billing_month,
            b.batch_type,
            DATE_FORMAT(b.issued_at, '${ISO}') AS issued_at,
            DATE_FORMAT(b.due_date, '%Y-%m-%d') AS due_date,
            CAST(d.amount_cents AS CHAR) AS amount_cents
       FROM apartment_dues d
       JOIN dues_batches b ON b.id = d.batch_id AND b.building_id = d.building_id
      WHERE d.building_id = ? AND d.apartment_id = ? AND b.status = 'ISSUED'
      ORDER BY b.billing_month, b.issued_at, d.id
      ${forUpdate ? "FOR UPDATE" : ""}`,
    [buildingId, apartmentId],
  );
  const titles = forUpdate ? new Map<string, string[]>() : await listBatchExpenseTitles(connection, buildingId, rows.map((row) => row.batch_id));
  return rows.map((row) => ({
    apartmentDueId: row.apartment_due_id,
    batchId: row.batch_id,
    billingMonth: row.billing_month,
    batchType: row.batch_type,
    issuedAt: row.issued_at,
    dueDate: row.due_date,
    amountCents: toCents(row.amount_cents),
    expenseTitles: titles.get(row.batch_id) ?? [],
  }));
}

async function listBatchExpenseTitles(connection: PoolConnection, buildingId: string, batchIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  const unique = [...new Set(batchIds)];
  if (unique.length === 0) return map;
  try {
    const [rows] = await connection.query<(RowDataPacket & { batch_id: string; title: string })[]>(
      `SELECT CAST(be.batch_id AS CHAR) AS batch_id, e.title
         FROM dues_batch_expenses be
         JOIN expenses e ON e.id = be.expense_id AND e.building_id = be.building_id
        WHERE be.building_id = ? AND be.batch_id IN (?)
        ORDER BY be.batch_id, e.expense_date, e.id`,
      [buildingId, unique],
    );
    for (const row of rows) map.set(row.batch_id, [...(map.get(row.batch_id) ?? []), row.title]);
  } catch {
    // Expense titles are informational only; never fail a financial screen because of them.
  }
  return map;
}

type TotalsRow = RowDataPacket & { apartment_due_id: string; entry_type: PaymentEntryType; status: PaymentStatus; total: string };

/** Allocation sums per due, split by approved payments, approved reversals and pending payments. */
export async function getAllocationTotals(connection: PoolConnection, buildingId: string, apartmentId: string): Promise<Map<string, DueAllocationTotals>> {
  const [rows] = await connection.execute<TotalsRow[]>(
    `SELECT CAST(a.apartment_due_id AS CHAR) AS apartment_due_id, p.entry_type, p.status, CAST(SUM(a.amount_cents) AS CHAR) AS total
       FROM payment_allocations a
       JOIN payments p ON p.id = a.payment_id AND p.building_id = a.building_id AND p.apartment_id = a.apartment_id
      WHERE a.building_id = ? AND a.apartment_id = ? AND p.status IN ('APPROVED','PENDING')
      GROUP BY a.apartment_due_id, p.entry_type, p.status`,
    [buildingId, apartmentId],
  );
  const map = new Map<string, DueAllocationTotals>();
  for (const row of rows) {
    const entry = map.get(row.apartment_due_id) ?? { approvedPaymentCents: ZERO, approvedReversalCents: ZERO, pendingPaymentCents: ZERO };
    const amount = toCents(row.total);
    if (row.status === "APPROVED" && row.entry_type === "PAYMENT") entry.approvedPaymentCents += amount;
    else if (row.status === "APPROVED" && row.entry_type === "REVERSAL") entry.approvedReversalCents += amount;
    else if (row.status === "PENDING" && row.entry_type === "PAYMENT") entry.pendingPaymentCents += amount;
    map.set(row.apartment_due_id, entry);
  }
  return map;
}

export async function getPendingPaymentsTotal(connection: PoolConnection, buildingId: string, apartmentId: string): Promise<bigint> {
  const [rows] = await connection.execute<(RowDataPacket & { total: string | null })[]>(
    `SELECT CAST(COALESCE(SUM(amount_cents), 0) AS CHAR) AS total
       FROM payments
      WHERE building_id = ? AND apartment_id = ? AND status = 'PENDING' AND entry_type = 'PAYMENT'`,
    [buildingId, apartmentId],
  );
  return toCents(rows[0]?.total ?? "0");
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export type PaymentRecord = {
  id: string;
  buildingId: string;
  apartmentId: string;
  apartmentNumber: string;
  amountCents: bigint;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  entryType: PaymentEntryType;
  originalPaymentId: string | null;
  correctionReason: string | null;
  notes: string | null;
  status: PaymentStatus;
  idempotencyKey: string | null;
  requestHash: string | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  approvalReason: string | null;
  rejectionReason: string | null;
  hasOpenReversal: boolean;
};

const PAYMENT_SELECT = `
  SELECT CAST(p.id AS CHAR) AS id, CAST(p.building_id AS CHAR) AS building_id, CAST(p.apartment_id AS CHAR) AS apartment_id,
         a.apartment_number, CAST(p.amount_cents AS CHAR) AS amount_cents,
         DATE_FORMAT(p.payment_date, '%Y-%m-%d') AS payment_date, p.payment_method, p.entry_type,
         CAST(p.original_payment_id AS CHAR) AS original_payment_id, p.correction_reason, p.notes, p.status,
         p.idempotency_key, p.request_hash,
         CAST(p.created_by AS CHAR) AS created_by, cu.name AS created_by_name, DATE_FORMAT(p.created_at, '${ISO}') AS created_at,
         CAST(p.reviewed_by AS CHAR) AS reviewed_by, ru.name AS reviewed_by_name, DATE_FORMAT(p.reviewed_at, '${ISO}') AS reviewed_at,
         p.approval_reason, p.rejection_reason,
         EXISTS (SELECT 1 FROM payments r WHERE r.open_reversal_of = p.id) AS has_open_reversal
    FROM payments p
    JOIN apartments a ON a.id = p.apartment_id AND a.building_id = p.building_id
    JOIN users cu ON cu.id = p.created_by
    LEFT JOIN users ru ON ru.id = p.reviewed_by`;

type PaymentRow = RowDataPacket & {
  id: string;
  building_id: string;
  apartment_id: string;
  apartment_number: string;
  amount_cents: string;
  payment_date: string;
  payment_method: PaymentMethod;
  entry_type: PaymentEntryType;
  original_payment_id: string | null;
  correction_reason: string | null;
  notes: string | null;
  status: PaymentStatus;
  idempotency_key: string | null;
  request_hash: string | null;
  created_by: string;
  created_by_name: string;
  created_at: string;
  reviewed_by: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  approval_reason: string | null;
  rejection_reason: string | null;
  has_open_reversal: number | string;
};

function mapPayment(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    buildingId: row.building_id,
    apartmentId: row.apartment_id,
    apartmentNumber: row.apartment_number,
    amountCents: toCents(row.amount_cents),
    paymentDate: row.payment_date,
    paymentMethod: row.payment_method,
    entryType: row.entry_type,
    originalPaymentId: row.original_payment_id,
    correctionReason: row.correction_reason,
    notes: row.notes,
    status: row.status,
    idempotencyKey: row.idempotency_key,
    requestHash: row.request_hash,
    createdById: row.created_by,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    reviewedById: row.reviewed_by,
    reviewedByName: row.reviewed_by_name,
    reviewedAt: row.reviewed_at,
    approvalReason: row.approval_reason,
    rejectionReason: row.rejection_reason,
    hasOpenReversal: Number(row.has_open_reversal) === 1,
  };
}

export function toPaymentSummary(record: PaymentRecord): PaymentSummary {
  return {
    id: record.id,
    buildingId: record.buildingId,
    apartmentId: record.apartmentId,
    apartmentNumber: record.apartmentNumber,
    amountCents: record.amountCents.toString(),
    paymentDate: record.paymentDate,
    paymentMethod: record.paymentMethod,
    entryType: record.entryType,
    status: record.status,
    originalPaymentId: record.originalPaymentId,
    createdById: record.createdById,
    createdByName: record.createdByName,
    createdAt: record.createdAt,
    reviewedByName: record.reviewedByName,
    reviewedAt: record.reviewedAt,
    hasOpenReversal: record.hasOpenReversal,
  };
}

export async function getPayment(connection: PoolConnection, buildingId: string, paymentId: string): Promise<PaymentRecord | null> {
  const [rows] = await connection.execute<PaymentRow[]>(`${PAYMENT_SELECT} WHERE p.id = ? AND p.building_id = ?`, [paymentId, buildingId]);
  return rows[0] ? mapPayment(rows[0]) : null;
}

/** Row-locks one payment (FOR UPDATE) and returns its status and type. */
export async function lockPayment(
  connection: PoolConnection,
  buildingId: string,
  paymentId: string,
): Promise<{ id: string; status: PaymentStatus; entryType: PaymentEntryType; originalPaymentId: string | null } | null> {
  const [rows] = await connection.execute<(RowDataPacket & { id: string; status: PaymentStatus; entry_type: PaymentEntryType; original_payment_id: string | null })[]>(
    `SELECT CAST(id AS CHAR) AS id, status, entry_type, CAST(original_payment_id AS CHAR) AS original_payment_id
       FROM payments WHERE id = ? AND building_id = ? FOR UPDATE`,
    [paymentId, buildingId],
  );
  const row = rows[0];
  return row ? { id: row.id, status: row.status, entryType: row.entry_type, originalPaymentId: row.original_payment_id } : null;
}

export async function findPaymentByIdempotencyKey(connection: PoolConnection, buildingId: string, key: string): Promise<PaymentRecord | null> {
  const [rows] = await connection.execute<PaymentRow[]>(`${PAYMENT_SELECT} WHERE p.building_id = ? AND p.idempotency_key = ?`, [buildingId, key]);
  return rows[0] ? mapPayment(rows[0]) : null;
}

export async function insertPayment(
  connection: PoolConnection,
  input: {
    buildingId: string;
    apartmentId: string;
    amountCents: bigint;
    paymentDate: string;
    entryType: PaymentEntryType;
    originalPaymentId: string | null;
    correctionReason: string | null;
    notes: string | null;
    idempotencyKey: string | null;
    requestHash: string | null;
    createdBy: string;
  },
): Promise<string> {
  const [result] = await connection.execute<ResultSetHeader>(
    `INSERT INTO payments (building_id, apartment_id, amount_cents, payment_date, payment_method, entry_type,
                           original_payment_id, correction_reason, notes, status, idempotency_key, request_hash, created_by)
     VALUES (?, ?, ?, ?, 'CASH', ?, ?, ?, ?, 'PENDING', ?, ?, ?)`,
    [
      input.buildingId,
      input.apartmentId,
      input.amountCents.toString(),
      input.paymentDate,
      input.entryType,
      input.originalPaymentId,
      input.correctionReason,
      input.notes,
      input.idempotencyKey,
      input.requestHash,
      input.createdBy,
    ],
  );
  return String(result.insertId);
}

export async function insertAllocations(
  connection: PoolConnection,
  scope: { buildingId: string; apartmentId: string; paymentId: string },
  lines: { apartmentDueId: string; amountCents: bigint }[],
): Promise<void> {
  for (const line of lines) {
    await connection.execute(
      `INSERT INTO payment_allocations (building_id, apartment_id, payment_id, apartment_due_id, amount_cents)
       VALUES (?, ?, ?, ?, ?)`,
      [scope.buildingId, scope.apartmentId, scope.paymentId, line.apartmentDueId, line.amountCents.toString()],
    );
  }
}

export type AllocationRecord = { id: string; apartmentDueId: string; billingMonth: string; dueAmountCents: bigint; amountCents: bigint };

export async function listPaymentAllocations(connection: PoolConnection, buildingId: string, paymentId: string, forUpdate = false): Promise<AllocationRecord[]> {
  const [rows] = await connection.execute<(RowDataPacket & { id: string; apartment_due_id: string; billing_month: string; due_amount: string; amount_cents: string })[]>(
    `SELECT CAST(pa.id AS CHAR) AS id, CAST(pa.apartment_due_id AS CHAR) AS apartment_due_id,
            DATE_FORMAT(b.billing_month, '%Y-%m-%d') AS billing_month,
            CAST(d.amount_cents AS CHAR) AS due_amount, CAST(pa.amount_cents AS CHAR) AS amount_cents
       FROM payment_allocations pa
       JOIN apartment_dues d ON d.id = pa.apartment_due_id AND d.building_id = pa.building_id AND d.apartment_id = pa.apartment_id
       JOIN dues_batches b ON b.id = d.batch_id AND b.building_id = d.building_id
      WHERE pa.building_id = ? AND pa.payment_id = ?
      ORDER BY b.billing_month, b.issued_at, d.id
      ${forUpdate ? "FOR UPDATE" : ""}`,
    [buildingId, paymentId],
  );
  return rows.map((row) => ({
    id: row.id,
    apartmentDueId: row.apartment_due_id,
    billingMonth: row.billing_month,
    dueAmountCents: toCents(row.due_amount),
    amountCents: toCents(row.amount_cents),
  }));
}

export async function listReversalsOf(connection: PoolConnection, buildingId: string, originalPaymentId: string): Promise<PaymentRecord[]> {
  const [rows] = await connection.execute<PaymentRow[]>(
    `${PAYMENT_SELECT} WHERE p.building_id = ? AND p.original_payment_id = ? AND p.entry_type = 'REVERSAL' ORDER BY p.id`,
    [buildingId, originalPaymentId],
  );
  return rows.map(mapPayment);
}

export async function countApprovedReversals(connection: PoolConnection, buildingId: string, originalPaymentId: string, excludeId?: string): Promise<number> {
  const [rows] = await connection.execute<(RowDataPacket & { n: number })[]>(
    `SELECT COUNT(*) AS n FROM payments
      WHERE building_id = ? AND original_payment_id = ? AND entry_type = 'REVERSAL' AND status = 'APPROVED' AND id <> ?`,
    [buildingId, originalPaymentId, excludeId ?? "0"],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function markReviewed(
  connection: PoolConnection,
  buildingId: string,
  paymentId: string,
  review: { status: "APPROVED" | "REJECTED"; reviewerId: string; approvalReason?: string | null; rejectionReason?: string | null },
): Promise<boolean> {
  const [result] = await connection.execute<ResultSetHeader>(
    `UPDATE payments
        SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP(3), approval_reason = ?, rejection_reason = ?
      WHERE id = ? AND building_id = ? AND status = 'PENDING'`,
    [review.status, review.reviewerId, review.approvalReason ?? null, review.rejectionReason ?? null, paymentId, buildingId],
  );
  return result.affectedRows === 1;
}

// ---------------------------------------------------------------------------
// Listing, filtering, statistics
// ---------------------------------------------------------------------------

function filterClause(buildingId: string, filters: Omit<PaymentListFilters, "page" | "pageSize">, options: { skipStatus?: boolean } = {}) {
  const where = ["p.building_id = ?"];
  const params: string[] = [buildingId];
  if (filters.apartmentId) {
    where.push("p.apartment_id = ?");
    params.push(filters.apartmentId);
  }
  if (filters.status && !options.skipStatus) {
    where.push("p.status = ?");
    params.push(filters.status);
  }
  if (filters.entryType) {
    where.push("p.entry_type = ?");
    params.push(filters.entryType);
  }
  if (filters.dateFrom) {
    where.push("p.payment_date >= ?");
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    where.push("p.payment_date <= ?");
    params.push(filters.dateTo);
  }
  return { sql: where.join(" AND "), params };
}

export async function listPayments(connection: PoolConnection, buildingId: string, filters: PaymentListFilters): Promise<{ items: PaymentRecord[]; total: number }> {
  const { sql, params } = filterClause(buildingId, filters);
  const [countRows] = await connection.execute<(RowDataPacket & { n: number })[]>(`SELECT COUNT(*) AS n FROM payments p WHERE ${sql}`, params);
  const limit = Math.trunc(filters.pageSize);
  const offset = Math.trunc((filters.page - 1) * filters.pageSize);
  const [rows] = await connection.execute<PaymentRow[]>(
    `${PAYMENT_SELECT} WHERE ${sql} ORDER BY p.payment_date DESC, p.id DESC LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  return { items: rows.map(mapPayment), total: Number(countRows[0]?.n ?? 0) };
}

/** Status counts (ignoring the status filter) and net confirmed total for the filtered period. */
export async function paymentStats(connection: PoolConnection, buildingId: string, filters: PaymentListFilters) {
  const { sql, params } = filterClause(buildingId, filters, { skipStatus: true });
  const [rows] = await connection.execute<(RowDataPacket & { pending: string; approved: string; rejected: string; confirmed: string })[]>(
    `SELECT CAST(COALESCE(SUM(p.status = 'PENDING'), 0) AS CHAR) AS pending,
            CAST(COALESCE(SUM(p.status = 'APPROVED'), 0) AS CHAR) AS approved,
            CAST(COALESCE(SUM(p.status = 'REJECTED'), 0) AS CHAR) AS rejected,
            CAST(COALESCE(SUM(CASE WHEN p.status = 'APPROVED' AND p.entry_type = 'PAYMENT' THEN p.amount_cents
                                   WHEN p.status = 'APPROVED' AND p.entry_type = 'REVERSAL' THEN -CAST(p.amount_cents AS SIGNED)
                                   ELSE 0 END), 0) AS CHAR) AS confirmed
       FROM payments p WHERE ${sql}`,
    params,
  );
  const row = rows[0];
  return {
    pendingCount: Number(row?.pending ?? 0),
    approvedCount: Number(row?.approved ?? 0),
    rejectedCount: Number(row?.rejected ?? 0),
    confirmedTotalCents: String(row?.confirmed ?? "0"),
  };
}

// ---------------------------------------------------------------------------
// Ledger contract for Statements & Dashboard (Task 04)
// ---------------------------------------------------------------------------

export async function listLedgerEntries(
  connection: PoolConnection,
  buildingId: string,
  options: { apartmentId?: string; statuses?: PaymentStatus[]; dateFrom?: string; dateTo?: string; limit?: number } = {},
): Promise<PaymentLedgerEntry[]> {
  const where = ["p.building_id = ?"];
  const params: string[] = [buildingId];
  if (options.apartmentId) {
    where.push("p.apartment_id = ?");
    params.push(options.apartmentId);
  }
  const statuses = (options.statuses ?? ["APPROVED"]).filter((s) => ["PENDING", "APPROVED", "REJECTED"].includes(s));
  if (statuses.length > 0) {
    where.push(`p.status IN (${statuses.map(() => "?").join(",")})`);
    params.push(...statuses);
  }
  if (options.dateFrom) {
    where.push("p.payment_date >= ?");
    params.push(options.dateFrom);
  }
  if (options.dateTo) {
    where.push("p.payment_date <= ?");
    params.push(options.dateTo);
  }
  const limit = options.limit ? `LIMIT ${Math.max(1, Math.min(1000, Math.trunc(options.limit)))}` : "";
  const [rows] = await connection.execute<
    (RowDataPacket & {
      id: string;
      apartment_id: string;
      amount_cents: string;
      entry_type: PaymentEntryType;
      status: PaymentStatus;
      payment_date: string;
      approved_at: string | null;
      original_payment_id: string | null;
    })[]
  >(
    `SELECT CAST(p.id AS CHAR) AS id, CAST(p.apartment_id AS CHAR) AS apartment_id, CAST(p.amount_cents AS CHAR) AS amount_cents,
            p.entry_type, p.status, DATE_FORMAT(p.payment_date, '%Y-%m-%d') AS payment_date,
            CASE WHEN p.status = 'APPROVED' THEN DATE_FORMAT(p.reviewed_at, '${ISO}') END AS approved_at,
            CAST(p.original_payment_id AS CHAR) AS original_payment_id
       FROM payments p
      WHERE ${where.join(" AND ")}
      ORDER BY p.payment_date DESC, p.id DESC ${limit}`,
    params,
  );
  if (rows.length === 0) return [];

  const [allocations] = await connection.query<(RowDataPacket & { payment_id: string; apartment_due_id: string; amount_cents: string })[]>(
    `SELECT CAST(payment_id AS CHAR) AS payment_id, CAST(apartment_due_id AS CHAR) AS apartment_due_id, CAST(amount_cents AS CHAR) AS amount_cents
       FROM payment_allocations WHERE building_id = ? AND payment_id IN (?) ORDER BY id`,
    [buildingId, rows.map((row) => row.id)],
  );
  const byPayment = new Map<string, AllocationLine[]>();
  for (const line of allocations) {
    byPayment.set(line.payment_id, [...(byPayment.get(line.payment_id) ?? []), { apartmentDueId: line.apartment_due_id, amountCents: line.amount_cents }]);
  }
  return rows.map((row) => ({
    paymentId: row.id,
    apartmentId: row.apartment_id,
    buildingId,
    amountCents: row.amount_cents,
    entryType: row.entry_type,
    status: row.status,
    paymentDate: row.payment_date,
    approvedAt: row.approved_at,
    originalPaymentId: row.original_payment_id,
    allocations: byPayment.get(row.id) ?? [],
  }));
}

/** Building-wide confirmed totals per apartment, for the Financial Dashboard. */
export async function listApartmentBalanceTotals(connection: PoolConnection, buildingId: string) {
  const [rows] = await connection.execute<(RowDataPacket & { apartment_id: string; apartment_number: string; issued: string; paid: string })[]>(
    `SELECT CAST(a.id AS CHAR) AS apartment_id, a.apartment_number,
            CAST(COALESCE((SELECT SUM(d.amount_cents) FROM apartment_dues d
                             JOIN dues_batches b ON b.id = d.batch_id AND b.building_id = d.building_id
                            WHERE d.building_id = a.building_id AND d.apartment_id = a.id AND b.status = 'ISSUED'), 0) AS CHAR) AS issued,
            CAST(COALESCE((SELECT SUM(CASE WHEN p.entry_type = 'PAYMENT' THEN CAST(pa.amount_cents AS SIGNED) ELSE -CAST(pa.amount_cents AS SIGNED) END)
                             FROM payment_allocations pa
                             JOIN payments p ON p.id = pa.payment_id
                            WHERE pa.building_id = a.building_id AND pa.apartment_id = a.id AND p.status = 'APPROVED'), 0) AS CHAR) AS paid
       FROM apartments a
      WHERE a.building_id = ?
      ORDER BY CAST(a.apartment_number AS UNSIGNED), a.apartment_number`,
    [buildingId],
  );
  return rows.map((row) => ({ apartmentId: row.apartment_id, apartmentNumber: row.apartment_number, issuedCents: toCents(row.issued), confirmedPaidCents: toCents(row.paid) }));
}
