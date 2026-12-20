// Linked full payment reversals (BIN-18, PAY-14..PAY-18). An approved payment is never edited or
// deleted: a correction is a new REVERSAL entry that copies the original allocations exactly and,
// once approved, cancels the original's financial effect. At most one reversal can be open
// (PENDING or APPROVED) per original payment — enforced here and by unique keys in 008.
import "server-only";
import { createHash } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import { createAuditLog } from "@/lib/audit";
import { reversalMatchesOriginal } from "./allocation";
import { conflict } from "./errors";
import type { PaymentRecord } from "./repository";
import {
  countApprovedReversals,
  findPaymentByIdempotencyKey,
  getPayment,
  insertAllocations,
  insertPayment,
  listPaymentAllocations,
  lockPayment,
} from "./repository";

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Why an original payment can't be reversed right now, or null when it can. */
export function reversalBlocker(original: Pick<PaymentRecord, "status" | "entryType" | "hasOpenReversal">): { code: string; message: string } | null {
  if (original.entryType === "REVERSAL") return { code: "REVERSAL_NOT_REVERSIBLE", message: "A reversal entry can't itself be reversed." };
  if (original.status !== "APPROVED") return { code: "PAYMENT_NOT_REVERSIBLE", message: "Only approved payments can be reversed." };
  if (original.hasOpenReversal) return { code: "REVERSAL_EXISTS", message: "This payment already has a pending or approved reversal." };
  return null;
}

/**
 * Creates a PENDING reversal of an approved payment. Call inside a transaction holding the building
 * finance lock. Returns the reversal id and whether it was a replay of an earlier identical request.
 */
export async function createReversal(
  connection: PoolConnection,
  input: { buildingId: string; originalPaymentId: string; userId: string; reason: string; idempotencyKey?: string },
): Promise<{ reversalId: string; replayed: boolean }> {
  const { buildingId, originalPaymentId, userId, reason } = input;

  if (input.idempotencyKey) {
    const existing = await findPaymentByIdempotencyKey(connection, buildingId, input.idempotencyKey);
    if (existing) {
      if (existing.entryType === "REVERSAL" && existing.originalPaymentId === originalPaymentId) return { reversalId: existing.id, replayed: true };
      throw conflict("This request key was already used for a different payment.", "IDEMPOTENCY_KEY_REUSED");
    }
  }

  const locked = await lockPayment(connection, buildingId, originalPaymentId);
  if (!locked) throw conflict("The original payment was not found in this building.", "NOT_FOUND");
  const original = await getPayment(connection, buildingId, originalPaymentId);
  if (!original) throw conflict("The original payment was not found in this building.", "NOT_FOUND");

  const blocker = reversalBlocker(original);
  if (blocker) throw conflict(blocker.message, blocker.code);

  const allocations = await listPaymentAllocations(connection, buildingId, originalPaymentId);
  const reversalId = await insertPayment(connection, {
    buildingId,
    apartmentId: original.apartmentId,
    amountCents: original.amountCents,
    paymentDate: todayUtc(),
    entryType: "REVERSAL",
    originalPaymentId,
    correctionReason: reason,
    notes: null,
    idempotencyKey: input.idempotencyKey ?? null,
    requestHash: input.idempotencyKey ? createHash("sha256").update(`reversal:${originalPaymentId}`).digest("hex") : null,
    createdBy: userId,
  });
  await insertAllocations(
    connection,
    { buildingId, apartmentId: original.apartmentId, paymentId: reversalId },
    allocations.map((line) => ({ apartmentDueId: line.apartmentDueId, amountCents: line.amountCents })),
  );

  await createAuditLog(connection, {
    actorUserId: userId,
    buildingId,
    action: "PAYMENT_REVERSAL_REQUESTED",
    entityType: "PAYMENT",
    entityId: reversalId,
    metadata: {
      originalPaymentId,
      apartmentId: original.apartmentId,
      amountCents: original.amountCents.toString(),
      correctionReason: reason,
      allocations: allocations.map((line) => ({ apartmentDueId: line.apartmentDueId, amountCents: line.amountCents.toString() })),
    },
  });

  return { reversalId, replayed: false };
}

/**
 * Locks the original payment and the reversal in a consistent order (ascending id: the original is
 * always older) and returns them. Used at the start of reversal approval and rejection.
 */
export async function lockReversalPair(connection: PoolConnection, buildingId: string, reversalId: string, originalPaymentId: string) {
  const [first, second] = BigInt(originalPaymentId) < BigInt(reversalId) ? [originalPaymentId, reversalId] : [reversalId, originalPaymentId];
  await lockPayment(connection, buildingId, first);
  await lockPayment(connection, buildingId, second);
}

/**
 * Revalidates a pending reversal at approval (PAY-17, PAY-18): the original is still an APPROVED
 * normal payment, no other reversal of it is approved, and the amount and allocations match exactly.
 */
export async function assertReversalApprovable(connection: PoolConnection, buildingId: string, reversal: PaymentRecord): Promise<PaymentRecord> {
  if (!reversal.originalPaymentId) throw conflict("This reversal has no original payment.", "REVERSAL_INVALID");
  const original = await getPayment(connection, buildingId, reversal.originalPaymentId);
  if (!original || original.entryType !== "PAYMENT" || original.status !== "APPROVED") {
    throw conflict("The original payment is no longer an approved payment, so it can't be reversed.", "PAYMENT_NOT_REVERSIBLE");
  }
  if ((await countApprovedReversals(connection, buildingId, original.id, reversal.id)) > 0) {
    throw conflict("This payment has already been reversed. A second reversal can't be approved.", "REVERSAL_EXISTS");
  }
  const [originalLines, reversalLines] = [
    await listPaymentAllocations(connection, buildingId, original.id, true),
    await listPaymentAllocations(connection, buildingId, reversal.id, true),
  ];
  const matches = reversalMatchesOriginal(
    { amountCents: original.amountCents, allocations: originalLines },
    { amountCents: reversal.amountCents, allocations: reversalLines },
  );
  if (!matches) {
    throw conflict("The reversal doesn't match the original payment's amount and allocations exactly.", "REVERSAL_MISMATCH");
  }
  return original;
}

