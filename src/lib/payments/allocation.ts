// FIFO and manual payment allocation (BIN-18). Pure functions over a FinancialPosition, so the same
// rules run at preview, at submission and again (against fresh data) at approval.
import "server-only";
import type { FinancialPosition } from "./balance";
import { conflict, invalid } from "./errors";
import { formatCents, minCents, sumCents, ZERO } from "./money";

export type ResolvedAllocation = { apartmentDueId: string; amountCents: bigint };

type Options = {
  /** At approval the data may have changed since submission: report 409 instead of 422. */
  stage?: "submit" | "approve";
  currencyCode?: string;
};

function failure(stage: Options["stage"], message: string, code: string, details?: unknown) {
  return stage === "approve" ? conflict(message, code, details) : invalid(message, code, undefined, details);
}

function checkPayable(position: FinancialPosition, amountCents: bigint, options: Options) {
  if (amountCents <= ZERO) throw invalid("The payment amount must be greater than zero.", "INVALID_AMOUNT", { amount: "Enter an amount greater than zero." });
  if (position.payableCents <= ZERO) {
    throw failure(options.stage, "This apartment has no outstanding confirmed balance to pay.", "NOTHING_PAYABLE", { payableCents: "0" });
  }
  if (amountCents > position.payableCents) {
    throw failure(
      options.stage,
      `The payment is more than the payable outstanding amount (${formatCents(position.payableCents, options.currencyCode)}). Excess cash is not accepted.`,
      options.stage === "approve" ? "OUTSTANDING_CHANGED" : "EXCESS_PAYMENT",
      { payableCents: position.payableCents.toString() },
    );
  }
}

/** Allocate to the oldest eligible dues first (billing month, issue time, due id). */
export function allocateFifo(position: FinancialPosition, amountCents: bigint, options: Options = {}): ResolvedAllocation[] {
  checkPayable(position, amountCents, options);
  let left = amountCents;
  const result: ResolvedAllocation[] = [];
  for (const due of position.dues) {
    if (left === ZERO) break;
    if (!due.eligible) continue;
    const take = minCents(left, due.remainingCents);
    result.push({ apartmentDueId: due.apartmentDueId, amountCents: take });
    left -= take;
  }
  if (left !== ZERO) {
    // Cannot happen when payableCents <= eligible remaining, kept as a hard invariant.
    throw failure(options.stage, "The payment could not be fully allocated to issued dues.", "UNALLOCATED_AMOUNT");
  }
  return result;
}

/**
 * Validate allocations chosen by the treasurer (or stored with a pending payment at approval):
 * every due belongs to this apartment and is issued and positive, no duplicates, positive amounts,
 * no allocation above the confirmed remaining amount, and the total equals the payment amount.
 */
export function validateAllocations(
  position: FinancialPosition,
  amountCents: bigint,
  lines: ResolvedAllocation[],
  options: Options = {},
): ResolvedAllocation[] {
  if (lines.length === 0) throw invalid("Allocate the payment to at least one due.", "NO_ALLOCATIONS");
  const dues = new Map(position.dues.map((due) => [due.apartmentDueId, due]));
  const seen = new Set<string>();
  const problems: { apartmentDueId: string; message: string }[] = [];

  for (const line of lines) {
    if (seen.has(line.apartmentDueId)) {
      throw invalid("Each due can appear only once in a payment.", "DUPLICATE_DUE", undefined, { apartmentDueId: line.apartmentDueId });
    }
    seen.add(line.apartmentDueId);
    if (line.amountCents <= ZERO) {
      throw invalid("Every allocation must be greater than zero.", "INVALID_ALLOCATION_AMOUNT", undefined, { apartmentDueId: line.apartmentDueId });
    }
    const due = dues.get(line.apartmentDueId);
    if (!due) {
      // Not an issued due of this apartment: draft/rejected run, another apartment, or another building.
      throw invalid("Payments can only be allocated to issued dues of the selected apartment.", "DUE_NOT_ELIGIBLE", undefined, { apartmentDueId: line.apartmentDueId });
    }
    if (due.amountCents <= ZERO) {
      throw invalid("Cash can't be allocated to a credit or zero-value due.", "DUE_NOT_POSITIVE", undefined, { apartmentDueId: line.apartmentDueId });
    }
    if (line.amountCents > due.remainingCents) {
      problems.push({
        apartmentDueId: line.apartmentDueId,
        message: `Allocation ${formatCents(line.amountCents, options.currencyCode)} is more than the remaining ${formatCents(due.remainingCents > ZERO ? due.remainingCents : ZERO, options.currencyCode)}.`,
      });
    }
  }

  if (problems.length > 0) {
    throw failure(
      options.stage,
      options.stage === "approve"
        ? "Another approved payment has already settled part of these dues. Reject this payment and record a new one."
        : "An allocation is more than the due's remaining outstanding amount.",
      options.stage === "approve" ? "OUTSTANDING_CHANGED" : "ALLOCATION_EXCEEDS_REMAINING",
      { problems },
    );
  }

  const total = sumCents(lines.map((line) => line.amountCents));
  if (total !== amountCents) {
    throw invalid(
      `The allocations total ${formatCents(total, options.currencyCode)} but the payment is ${formatCents(amountCents, options.currencyCode)}. They must match exactly.`,
      "ALLOCATION_TOTAL_MISMATCH",
      undefined,
      { allocatedCents: total.toString(), amountCents: amountCents.toString() },
    );
  }

  checkPayable(position, amountCents, options);

  // Keep FIFO display order.
  const order = new Map(position.dues.map((due, index) => [due.apartmentDueId, index]));
  return [...lines].sort((a, b) => (order.get(a.apartmentDueId) ?? 0) - (order.get(b.apartmentDueId) ?? 0));
}

/** A reversal must copy the original allocations exactly (same dues, same amounts) and the full amount. */
export function reversalMatchesOriginal(
  original: { amountCents: bigint; allocations: ResolvedAllocation[] },
  reversal: { amountCents: bigint; allocations: ResolvedAllocation[] },
): boolean {
  if (original.amountCents !== reversal.amountCents) return false;
  if (original.allocations.length !== reversal.allocations.length) return false;
  const expected = new Map(original.allocations.map((line) => [line.apartmentDueId, line.amountCents]));
  for (const line of reversal.allocations) {
    if (expected.get(line.apartmentDueId) !== line.amountCents) return false;
    expected.delete(line.apartmentDueId);
  }
  return expected.size === 0 && sumCents(reversal.allocations.map((line) => line.amountCents)) === reversal.amountCents;
}
