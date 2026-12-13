// Payment Management service (BIN-18): UI → API route → service → repository → MySQL.
// Every function validates the user's roles in the building on the server, scopes every query
// by building and apartment, and runs financial changes in one transaction under the building
// finance lock with row locks on the affected payment, apartment and due rows.
import "server-only";
import { createHash } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { buildingFinanceLock } from "@/lib/buildings/locks";
import { NamedLockTimeoutError, withTransaction } from "@/lib/database/transaction";
import { requirePathId } from "@/lib/http";
import { allocateFifo, validateAllocations, type ResolvedAllocation } from "./allocation";
import { toSummary, type FinancialPosition } from "./balance";
import { loadFinancialPosition } from "./balance-service";
import { conflict, invalid, notFound, PaymentError, translateDatabaseError } from "./errors";
import { formatCents, ZERO } from "./money";
import { loadRoleCodes, otherApproverAvailable, permissionsFor, requirePaymentPermission } from "./permissions";
import {
  findPaymentByIdempotencyKey,
  getApartment,
  getBuildingCurrency,
  getPayment,
  insertAllocations,
  insertPayment,
  listApartmentOptions,
  listPaymentAllocations,
  listPayments as listPaymentRecords,
  listReversalsOf,
  lockPayment,
  markReviewed,
  paymentStats,
  toPaymentSummary,
  type PaymentRecord,
} from "./repository";
import { assertReversalApprovable, createReversal, lockReversalPair, reversalBlocker } from "./reversal";
import type {
  AllocationPreviewLine,
  ApartmentFinancialSummary,
  PaymentDetail,
  PaymentListResult,
  PaymentPreview,
} from "./types";
import {
  parseApproveInput,
  parseListFilters,
  parsePreviewInput,
  parseRecordInput,
  parseRejectInput,
  parseReversalInput,
  validateSelfApprovalReason,
  type PaymentInput,
} from "./validation";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function withConnection<T>(operation: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection();
  try {
    return await operation(connection);
  } finally {
    connection.release();
  }
}

/** One financial transaction under the per-building lock; database integrity errors become API errors. */
async function runFinancial<T>(buildingId: string, operation: (connection: PoolConnection) => Promise<T>): Promise<T> {
  try {
    return await withTransaction(operation, { lock: buildingFinanceLock(buildingId) });
  } catch (error) {
    if (error instanceof NamedLockTimeoutError) {
      throw conflict("Another financial action in this building is in progress. Please try again in a moment.", "FINANCE_BUSY");
    }
    throw translateDatabaseError(error);
  }
}

async function requireApartment(connection: PoolConnection, buildingId: string, apartmentId: string, forUpdate = false) {
  const apartment = await getApartment(connection, buildingId, apartmentId, forUpdate);
  // Same answer for "doesn't exist" and "belongs to another building" (PAY-20).
  if (!apartment) throw invalid("Choose an apartment of this building.", "APARTMENT_NOT_FOUND", { apartmentId: "Choose an apartment of this building." });
  return apartment;
}

function resolveAllocations(position: FinancialPosition, input: PaymentInput, currencyCode: string, stage: "submit" | "approve" = "submit"): ResolvedAllocation[] {
  if (input.allocationMode === "FIFO") return allocateFifo(position, input.amountCents, { stage, currencyCode });
  const lines = (input.allocations ?? []).map((line) => ({ apartmentDueId: line.apartmentDueId, amountCents: line.amountCents }));
  return validateAllocations(position, input.amountCents, lines, { stage, currencyCode });
}

function previewLines(position: FinancialPosition, allocations: ResolvedAllocation[]): AllocationPreviewLine[] {
  const dues = new Map(position.dues.map((due) => [due.apartmentDueId, due]));
  return allocations.map((line) => {
    const due = dues.get(line.apartmentDueId)!;
    return {
      apartmentDueId: line.apartmentDueId,
      amountCents: line.amountCents.toString(),
      billingMonth: due.billingMonth,
      dueAmountCents: due.amountCents.toString(),
      remainingBeforeCents: due.remainingCents.toString(),
      remainingAfterCents: (due.remainingCents - line.amountCents).toString(),
    };
  });
}

function requestHash(buildingId: string, input: PaymentInput): string {
  const canonical = JSON.stringify({
    buildingId,
    apartmentId: input.apartmentId,
    amountCents: input.amountCents.toString(),
    paymentDate: input.paymentDate,
    notes: input.notes ?? null,
    allocationMode: input.allocationMode,
    allocations:
      input.allocationMode === "MANUAL"
        ? (input.allocations ?? [])
            .map((line) => ({ d: line.apartmentDueId, a: line.amountCents.toString() }))
            .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
        : null,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** GET /payments — filtered, paginated building payments with status counts. */
export async function listPayments(buildingId: string, userId: string, params: URLSearchParams): Promise<PaymentListResult> {
  requirePathId(buildingId, "Building");
  const filters = parseListFilters(params);
  return withConnection(async (connection) => {
    const { permissions } = await requirePaymentPermission(connection, userId, buildingId, "canView");
    const [list, stats, currencyCode, apartments] = [
      await listPaymentRecords(connection, buildingId, filters),
      await paymentStats(connection, buildingId, filters),
      await getBuildingCurrency(connection, buildingId),
      await listApartmentOptions(connection, buildingId),
    ];
    return {
      items: list.items.map(toPaymentSummary),
      page: filters.page,
      pageSize: filters.pageSize,
      total: list.total,
      currencyCode,
      stats,
      permissions,
      apartments: apartments.map((apartment) => ({ id: apartment.id, apartmentNumber: apartment.apartmentNumber })),
    };
  });
}

/** Apartments a treasurer can record a payment for (all apartments of the building). */
export async function listPaymentApartments(buildingId: string, userId: string) {
  requirePathId(buildingId, "Building");
  return withConnection(async (connection) => {
    await requirePaymentPermission(connection, userId, buildingId, "canView");
    const [apartments, currencyCode] = [await listApartmentOptions(connection, buildingId), await getBuildingCurrency(connection, buildingId)];
    return { apartments, currencyCode };
  });
}

/** GET /apartments/:apartmentId/outstanding-dues — issued dues with confirmed paid and remaining amounts. */
export async function getOutstandingDues(buildingId: string, apartmentId: string, userId: string): Promise<ApartmentFinancialSummary> {
  requirePathId(buildingId, "Building");
  requirePathId(apartmentId, "Apartment");
  return withConnection(async (connection) => {
    await requirePaymentPermission(connection, userId, buildingId, "canView");
    const apartment = await getApartment(connection, buildingId, apartmentId);
    if (!apartment) throw notFound("Apartment");
    const position = await loadFinancialPosition(connection, buildingId, apartmentId);
    const currencyCode = await getBuildingCurrency(connection, buildingId);
    return toSummary(position, { buildingId, apartmentId, apartmentNumber: apartment.apartmentNumber, currencyCode });
  });
}

async function buildDetail(connection: PoolConnection, buildingId: string, record: PaymentRecord, userId: string, roles: Set<string>): Promise<PaymentDetail> {
  const permissions = permissionsFor(roles);
  const [allocations, reversals, original, currencyCode, position] = [
    await listPaymentAllocations(connection, buildingId, record.id),
    record.entryType === "PAYMENT" ? await listReversalsOf(connection, buildingId, record.id) : [],
    record.originalPaymentId ? await getPayment(connection, buildingId, record.originalPaymentId) : null,
    await getBuildingCurrency(connection, buildingId),
    await loadFinancialPosition(connection, buildingId, record.apartmentId),
  ];

  const isRecorder = record.createdById === userId;
  const otherApprover = isRecorder ? await otherApproverAvailable(connection, buildingId, userId) : true;
  const pending = record.status === "PENDING";
  const canDecide = permissions.canReview && pending;
  const delta = record.entryType === "PAYMENT" ? -record.amountCents : record.amountCents;

  return {
    ...toPaymentSummary(record),
    currencyCode,
    notes: record.notes,
    correctionReason: record.correctionReason,
    approvalReason: record.approvalReason,
    rejectionReason: record.rejectionReason,
    reviewedById: record.reviewedById,
    allocations: allocations.map((line) => ({
      id: line.id,
      apartmentDueId: line.apartmentDueId,
      billingMonth: line.billingMonth,
      dueAmountCents: line.dueAmountCents.toString(),
      amountCents: line.amountCents.toString(),
    })),
    reversals: reversals.map(toPaymentSummary),
    originalPayment: original ? toPaymentSummary(original) : null,
    permissions,
    actions: {
      approve: canDecide && !(isRecorder && otherApprover),
      reject: canDecide,
      reverse: permissions.canRequestReversal && reversalBlocker(record) === null,
    },
    selfApproval: { isRecorder, otherApproverAvailable: otherApprover },
    balance: {
      currentBalanceCents: position.balanceCents.toString(),
      projectedBalanceCents: (pending ? position.balanceCents + delta : position.balanceCents).toString(),
    },
  };
}

/** GET /payments/:paymentId */
export async function getPaymentDetail(buildingId: string, paymentId: string, userId: string): Promise<PaymentDetail> {
  requirePathId(buildingId, "Building");
  requirePathId(paymentId, "Payment");
  return withConnection(async (connection) => {
    const { roles } = await requirePaymentPermission(connection, userId, buildingId, "canView");
    const record = await getPayment(connection, buildingId, paymentId);
    if (!record) throw notFound();
    return buildDetail(connection, buildingId, record, userId, roles);
  });
}

// ---------------------------------------------------------------------------
// Preview and record
// ---------------------------------------------------------------------------

/** POST /payments/preview — FIFO or manual allocation preview; nothing is saved. */
export async function previewPayment(buildingId: string, userId: string, body: unknown): Promise<PaymentPreview> {
  requirePathId(buildingId, "Building");
  const input = parsePreviewInput(body);
  return withConnection(async (connection) => {
    await requirePaymentPermission(connection, userId, buildingId, "canRecord");
    const apartment = await requireApartment(connection, buildingId, input.apartmentId);
    const currencyCode = await getBuildingCurrency(connection, buildingId);
    const position = await loadFinancialPosition(connection, buildingId, input.apartmentId);
    const allocations = resolveAllocations(position, input, currencyCode);
    const total = allocations.reduce((sum, line) => sum + line.amountCents, ZERO);
    return {
      apartmentId: input.apartmentId,
      amountCents: input.amountCents.toString(),
      mode: input.allocationMode,
      allocations: previewLines(position, allocations),
      totalAllocatedCents: total.toString(),
      balanceBeforeCents: position.balanceCents.toString(),
      projectedBalanceCents: (position.balanceCents - total).toString(),
      summary: toSummary(position, { buildingId, apartmentId: input.apartmentId, apartmentNumber: apartment.apartmentNumber, currencyCode }),
    };
  });
}

/**
 * POST /payments — records a PENDING cash payment with its allocations in one transaction (PAY-10).
 * A repeated request with the same idempotency key returns the original payment instead of a duplicate.
 */
export async function recordPayment(buildingId: string, userId: string, body: unknown): Promise<{ payment: PaymentDetail; replayed: boolean }> {
  requirePathId(buildingId, "Building");
  const input = parseRecordInput(body);
  const hash = requestHash(buildingId, input);

  const result = await runFinancial(buildingId, async (connection) => {
    const { roles } = await requirePaymentPermission(connection, userId, buildingId, "canRecord", true);

    const existing = await findPaymentByIdempotencyKey(connection, buildingId, input.idempotencyKey);
    if (existing) {
      if (existing.requestHash !== hash || existing.createdById !== userId) {
        throw conflict("This request key was already used for a different payment.", "IDEMPOTENCY_KEY_REUSED");
      }
      return { paymentId: existing.id, replayed: true, roles };
    }

    await requireApartment(connection, buildingId, input.apartmentId, true);
    const currencyCode = await getBuildingCurrency(connection, buildingId);
    const position = await loadFinancialPosition(connection, buildingId, input.apartmentId);
    const allocations = resolveAllocations(position, input, currencyCode);

    const paymentId = await insertPayment(connection, {
      buildingId,
      apartmentId: input.apartmentId,
      amountCents: input.amountCents,
      paymentDate: input.paymentDate,
      entryType: "PAYMENT",
      originalPaymentId: null,
      correctionReason: null,
      notes: input.notes,
      idempotencyKey: input.idempotencyKey,
      requestHash: hash,
      createdBy: userId,
    });
    await insertAllocations(connection, { buildingId, apartmentId: input.apartmentId, paymentId }, allocations);

    await createAuditLog(connection, {
      actorUserId: userId,
      buildingId,
      action: "PAYMENT_RECORDED",
      entityType: "PAYMENT",
      entityId: paymentId,
      metadata: {
        apartmentId: input.apartmentId,
        amountCents: input.amountCents.toString(),
        paymentDate: input.paymentDate,
        paymentMethod: "CASH",
        allocationMode: input.allocationMode,
        allocations: allocations.map((line) => ({ apartmentDueId: line.apartmentDueId, amountCents: line.amountCents.toString() })),
      },
    });
    return { paymentId, replayed: false, roles };
  });

  const payment = await withConnection(async (connection) => {
    const record = await getPayment(connection, buildingId, result.paymentId);
    if (!record) throw notFound();
    return buildDetail(connection, buildingId, record, userId, result.roles);
  });
  return { payment, replayed: result.replayed };
}

// ---------------------------------------------------------------------------
// Review: approve and reject (payments and reversals share these endpoints)
// ---------------------------------------------------------------------------

/**
 * POST /payments/:paymentId/approve — revalidates permissions, status, the self-approval rule and the
 * current outstanding amounts under the building finance lock, then marks the entry APPROVED (PAY-21, PAY-24).
 * If another approval already consumed the outstanding balance, it fails with 409 and changes nothing.
 */
export async function approvePayment(buildingId: string, paymentId: string, userId: string, body: unknown): Promise<PaymentDetail> {
  requirePathId(buildingId, "Building");
  requirePathId(paymentId, "Payment");
  const input = parseApproveInput(body);

  const roles = await runFinancial(buildingId, async (connection) => {
    const { roles } = await requirePaymentPermission(connection, userId, buildingId, "canReview", true);

    const peek = await getPayment(connection, buildingId, paymentId);
    if (!peek) throw notFound();
    if (peek.entryType === "REVERSAL" && peek.originalPaymentId) await lockReversalPair(connection, buildingId, paymentId, peek.originalPaymentId);
    else await lockPayment(connection, buildingId, paymentId);

    const record = await getPayment(connection, buildingId, paymentId);
    if (!record) throw notFound();
    if (record.status !== "PENDING") {
      throw conflict(`This ${record.entryType === "REVERSAL" ? "reversal" : "payment"} has already been ${record.status.toLowerCase()}.`, "PAYMENT_NOT_PENDING");
    }

    // Self-approval exception (PAY-25)
    let approvalReason: string | null = null;
    const selfApproval = record.createdById === userId;
    if (selfApproval) {
      if (await otherApproverAvailable(connection, buildingId, userId)) {
        throw new PaymentError(403, "You recorded this entry. Another building administrator must approve it.", "SELF_APPROVAL_NOT_ALLOWED");
      }
      approvalReason = validateSelfApprovalReason(input.selfApprovalReason);
    }

    await requireApartment(connection, buildingId, record.apartmentId, true);
    const position = await loadFinancialPosition(connection, buildingId, record.apartmentId, true);
    const allocations = await listPaymentAllocations(connection, buildingId, record.id, true);
    const currencyCode = await getBuildingCurrency(connection, buildingId);

    let original: PaymentRecord | null = null;
    if (record.entryType === "PAYMENT") {
      validateAllocations(
        position,
        record.amountCents,
        allocations.map((line) => ({ apartmentDueId: line.apartmentDueId, amountCents: line.amountCents })),
        { stage: "approve", currencyCode },
      );
    } else {
      original = await assertReversalApprovable(connection, buildingId, record);
    }

    if (!(await markReviewed(connection, buildingId, record.id, { status: "APPROVED", reviewerId: userId, approvalReason }))) {
      throw conflict("This entry was reviewed by someone else a moment ago.", "PAYMENT_NOT_PENDING");
    }

    const delta = record.entryType === "PAYMENT" ? -record.amountCents : record.amountCents;
    await createAuditLog(connection, {
      actorUserId: userId,
      buildingId,
      action: record.entryType === "PAYMENT" ? "PAYMENT_APPROVED" : "PAYMENT_REVERSAL_APPROVED",
      entityType: "PAYMENT",
      entityId: record.id,
      metadata: {
        apartmentId: record.apartmentId,
        amountCents: record.amountCents.toString(),
        entryType: record.entryType,
        originalPaymentId: original?.id ?? null,
        recordedBy: record.createdById,
        selfApproval,
        selfApprovalReason: approvalReason,
        balanceBeforeCents: position.balanceCents.toString(),
        balanceAfterCents: (position.balanceCents + delta).toString(),
        balanceAfterFormatted: formatCents(position.balanceCents + delta, currencyCode),
      },
    });
    return roles;
  });

  return withConnection(async (connection) => {
    const record = await getPayment(connection, buildingId, paymentId);
    if (!record) throw notFound();
    return buildDetail(connection, buildingId, record, userId, roles);
  });
}

/** POST /payments/:paymentId/reject — requires a reason; rejected entries never affect balances (PAY-19). */
export async function rejectPayment(buildingId: string, paymentId: string, userId: string, body: unknown): Promise<PaymentDetail> {
  requirePathId(buildingId, "Building");
  requirePathId(paymentId, "Payment");
  const input = parseRejectInput(body);

  const roles = await runFinancial(buildingId, async (connection) => {
    const { roles } = await requirePaymentPermission(connection, userId, buildingId, "canReview", true);
    const locked = await lockPayment(connection, buildingId, paymentId);
    if (!locked) throw notFound();
    const record = await getPayment(connection, buildingId, paymentId);
    if (!record) throw notFound();
    if (record.status !== "PENDING") {
      throw conflict(`This ${record.entryType === "REVERSAL" ? "reversal" : "payment"} has already been ${record.status.toLowerCase()}.`, "PAYMENT_NOT_PENDING");
    }
    if (!(await markReviewed(connection, buildingId, record.id, { status: "REJECTED", reviewerId: userId, rejectionReason: input.reason }))) {
      throw conflict("This entry was reviewed by someone else a moment ago.", "PAYMENT_NOT_PENDING");
    }
    await createAuditLog(connection, {
      actorUserId: userId,
      buildingId,
      action: record.entryType === "PAYMENT" ? "PAYMENT_REJECTED" : "PAYMENT_REVERSAL_REJECTED",
      entityType: "PAYMENT",
      entityId: record.id,
      metadata: {
        apartmentId: record.apartmentId,
        amountCents: record.amountCents.toString(),
        entryType: record.entryType,
        originalPaymentId: record.originalPaymentId,
        rejectionReason: input.reason,
      },
    });
    return roles;
  });

  return withConnection(async (connection) => {
    const record = await getPayment(connection, buildingId, paymentId);
    if (!record) throw notFound();
    return buildDetail(connection, buildingId, record, userId, roles);
  });
}

// ---------------------------------------------------------------------------
// Reversal request
// ---------------------------------------------------------------------------

/** POST /payments/:paymentId/reverse — creates a linked PENDING full reversal (PAY-14, PAY-15). */
export async function requestReversal(buildingId: string, paymentId: string, userId: string, body: unknown): Promise<{ payment: PaymentDetail; replayed: boolean }> {
  requirePathId(buildingId, "Building");
  requirePathId(paymentId, "Payment");
  const input = parseReversalInput(body);

  const result = await runFinancial(buildingId, async (connection) => {
    const { roles } = await requirePaymentPermission(connection, userId, buildingId, "canRequestReversal", true);
    const peek = await getPayment(connection, buildingId, paymentId);
    if (!peek) throw notFound();
    const created = await createReversal(connection, {
      buildingId,
      originalPaymentId: paymentId,
      userId,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey?.toLowerCase(),
    });
    return { ...created, roles };
  });

  const payment = await withConnection(async (connection) => {
    const record = await getPayment(connection, buildingId, result.reversalId);
    if (!record) throw notFound();
    return buildDetail(connection, buildingId, record, userId, result.roles);
  });
  return { payment, replayed: result.replayed };
}

/** Approved financial records are immutable (PAY-13): there is no edit or delete operation. */
export function refuseModification(): never {
  throw new PaymentError(
    405,
    "Payments can't be edited or deleted. Reject a pending payment, or request a reversal of an approved one.",
    "PAYMENT_IMMUTABLE",
  );
}


/** For pages (Server Components): the user's payment permissions in the building, from all their roles. */
export async function getPaymentPagePermissions(buildingId: string, userId: string) {
  return withConnection(async (connection) => permissionsFor(await loadRoleCodes(connection, userId, buildingId)));
}
