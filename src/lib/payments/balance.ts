// Shared financial balance calculation (BIN-18), used by Payment Management and intended for
// Apartment Statements and the Financial Dashboard (Task 04) so every screen shows the same numbers.
//
// Confirmed balance = Σ issued signed dues − (Σ approved payment allocations − Σ approved reversal allocations)
// Pending and rejected payments never change it. Nothing here is stored: it is always derived.
//
// Agreed credit rule (Sprint 04 decision, documented in docs/BIN-18-payment-management.md):
//   * a negative issued due (credit adjustment) counts towards the apartment balance but never receives cash;
//   * an apartment credit reduces what may be paid: payable = min(Σ remaining of positive dues, max(0, balance));
//   * excess or unallocated cash is refused — every cent of a payment must be allocated to an issued due.
import { maxCents, minCents, sumCents, ZERO } from "./money";
import type { ApartmentFinancialSummary, DuePosition, SettlementStatus } from "./types";

export type IssuedDueRecord = {
  apartmentDueId: string;
  batchId: string;
  billingMonth: string;
  batchType: string;
  issuedAt: string;
  dueDate: string;
  amountCents: bigint;
  expenseTitles: string[];
};

export type DueAllocationTotals = {
  approvedPaymentCents: bigint;
  approvedReversalCents: bigint;
  pendingPaymentCents: bigint;
};

export type FinancialPosition = {
  dues: (IssuedDueRecord & { confirmedPaidCents: bigint; remainingCents: bigint; pendingAllocatedCents: bigint; eligible: boolean })[];
  totalIssuedCents: bigint;
  totalConfirmedPaidCents: bigint;
  balanceCents: bigint;
  pendingPaymentsCents: bigint;
  eligibleRemainingCents: bigint;
  payableCents: bigint;
  settlementStatus: SettlementStatus;
};

/** FIFO order: billing month, then issuance time, then numeric due id. */
export function compareDuesFifo(a: Pick<IssuedDueRecord, "billingMonth" | "issuedAt" | "apartmentDueId">, b: Pick<IssuedDueRecord, "billingMonth" | "issuedAt" | "apartmentDueId">): number {
  if (a.billingMonth !== b.billingMonth) return a.billingMonth < b.billingMonth ? -1 : 1;
  if (a.issuedAt !== b.issuedAt) return a.issuedAt < b.issuedAt ? -1 : 1;
  const left = BigInt(a.apartmentDueId);
  const right = BigInt(b.apartmentDueId);
  return left === right ? 0 : left < right ? -1 : 1;
}

export function settlementStatusFor(balanceCents: bigint, totalConfirmedPaidCents: bigint): SettlementStatus {
  if (balanceCents < ZERO) return "CREDIT";
  if (balanceCents === ZERO) return "PAID";
  return totalConfirmedPaidCents > ZERO ? "PARTIALLY_PAID" : "UNPAID";
}

export function computeFinancialPosition(
  dues: IssuedDueRecord[],
  totalsByDue: Map<string, DueAllocationTotals>,
  pendingPaymentsCents: bigint = ZERO,
): FinancialPosition {
  const positioned = [...dues].sort(compareDuesFifo).map((due) => {
    const totals = totalsByDue.get(due.apartmentDueId);
    const confirmedPaidCents = (totals?.approvedPaymentCents ?? ZERO) - (totals?.approvedReversalCents ?? ZERO);
    const remainingCents = due.amountCents - confirmedPaidCents;
    return {
      ...due,
      confirmedPaidCents,
      remainingCents,
      pendingAllocatedCents: totals?.pendingPaymentCents ?? ZERO,
      eligible: due.amountCents > ZERO && remainingCents > ZERO,
    };
  });

  const totalIssuedCents = sumCents(positioned.map((due) => due.amountCents));
  const totalConfirmedPaidCents = sumCents(positioned.map((due) => due.confirmedPaidCents));
  const balanceCents = totalIssuedCents - totalConfirmedPaidCents;
  const eligibleRemainingCents = sumCents(positioned.filter((due) => due.eligible).map((due) => due.remainingCents));
  const payableCents = minCents(eligibleRemainingCents, maxCents(ZERO, balanceCents));

  return {
    dues: positioned,
    totalIssuedCents,
    totalConfirmedPaidCents,
    balanceCents,
    pendingPaymentsCents,
    eligibleRemainingCents,
    payableCents,
    settlementStatus: settlementStatusFor(balanceCents, totalConfirmedPaidCents),
  };
}

export function toSummary(
  position: FinancialPosition,
  context: { buildingId: string; apartmentId: string; apartmentNumber: string; currencyCode: string },
): ApartmentFinancialSummary {
  const dues: DuePosition[] = position.dues.map((due) => ({
    apartmentDueId: due.apartmentDueId,
    batchId: due.batchId,
    billingMonth: due.billingMonth,
    batchType: due.batchType,
    issuedAt: due.issuedAt,
    dueDate: due.dueDate,
    amountCents: due.amountCents.toString(),
    confirmedPaidCents: due.confirmedPaidCents.toString(),
    remainingCents: due.remainingCents.toString(),
    pendingAllocatedCents: due.pendingAllocatedCents.toString(),
    eligible: due.eligible,
    expenseTitles: due.expenseTitles,
  }));
  return {
    ...context,
    totalIssuedCents: position.totalIssuedCents.toString(),
    totalConfirmedPaidCents: position.totalConfirmedPaidCents.toString(),
    balanceCents: position.balanceCents.toString(),
    pendingPaymentsCents: position.pendingPaymentsCents.toString(),
    payableCents: position.payableCents.toString(),
    settlementStatus: position.settlementStatus,
    dues,
  };
}
