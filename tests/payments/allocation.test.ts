// Unit tests for the payment allocation, balance and validation logic (BIN-18). No database needed.
// Run: npm run test:payments
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { allocateFifo, reversalMatchesOriginal, validateAllocations } from "@/lib/payments/allocation";
import { compareDuesFifo, computeFinancialPosition, settlementStatusFor, type DueAllocationTotals, type IssuedDueRecord } from "@/lib/payments/balance";
import { centsToInput, formatCents, MAX_PAYMENT_CENTS, parseMoneyInput } from "@/lib/payments/money";
import { parseListFilters, parseRecordInput, parseRejectInput, validateSelfApprovalReason } from "@/lib/payments/validation";

const c = (value: number | string) => BigInt(value);
const ZERO = c(0);

function due(id: string, billingMonth: string, amountCents: number, issuedAt = `${billingMonth}T09:00:00.000000Z`): IssuedDueRecord {
  return { apartmentDueId: id, batchId: `b${id}`, billingMonth, batchType: "REGULAR", issuedAt, dueDate: billingMonth, amountCents: c(amountCents), expenseTitles: [] };
}

function totals(entries: Record<string, Partial<Record<keyof DueAllocationTotals, number>>>): Map<string, DueAllocationTotals> {
  return new Map(
    Object.entries(entries).map(([id, t]) => [
      id,
      { approvedPaymentCents: c(t.approvedPaymentCents ?? 0), approvedReversalCents: c(t.approvedReversalCents ?? 0), pendingPaymentCents: c(t.pendingPaymentCents ?? 0) },
    ]),
  );
}

// Spec §8.4: October $50, November $100, December $150
const SPEC_DUES = [due("3", "2026-12-01", 15000), due("1", "2026-10-01", 5000), due("2", "2026-11-01", 10000)];

function code(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return (error as { code?: string }).code ?? "UNKNOWN";
  }
  return "NO_ERROR";
}

describe("financial position (confirmed balance)", () => {
  it("derives balance = issued − (approved payments − approved reversals); pending is ignored (PAY-T14, PAY-23)", () => {
    const position = computeFinancialPosition(SPEC_DUES, totals({ "1": { approvedPaymentCents: 5000, pendingPaymentCents: 9999 }, "2": { approvedPaymentCents: 4000, approvedReversalCents: 4000 } }), c(9999));
    assert.equal(position.totalIssuedCents, c(30000));
    assert.equal(position.totalConfirmedPaidCents, c(5000));
    assert.equal(position.balanceCents, c(25000));
    assert.equal(position.payableCents, c(25000));
    assert.equal(position.dues[0].eligible, false, "October is fully paid");
    assert.equal(position.dues[1].remainingCents, c(10000), "the approved reversal restored November");
  });

  it("orders dues FIFO by billing month, then issue time, then numeric id", () => {
    const sorted = [due("10", "2026-11-01", 1, "2026-11-02T00:00:00Z"), due("9", "2026-11-01", 1, "2026-11-02T00:00:00Z"), due("2", "2026-11-01", 1, "2026-11-01T00:00:00Z"), due("100", "2026-10-01", 1)].sort(compareDuesFifo);
    assert.deepEqual(sorted.map((d) => d.apartmentDueId), ["100", "2", "9", "10"]);
  });

  it("credits reduce the payable amount and never receive cash (PAY-T35)", () => {
    const position = computeFinancialPosition([due("1", "2026-10-01", 10000), due("2", "2026-12-01", -3000)], new Map());
    assert.equal(position.balanceCents, c(7000));
    assert.equal(position.eligibleRemainingCents, c(10000));
    assert.equal(position.payableCents, c(7000));
    assert.equal(position.dues.find((d) => d.apartmentDueId === "2")?.eligible, false);
  });

  it("settlement status is separate from payment approval status (§8.7)", () => {
    assert.equal(settlementStatusFor(c(10000), ZERO), "UNPAID");
    assert.equal(settlementStatusFor(c(6000), c(4000)), "PARTIALLY_PAID");
    assert.equal(settlementStatusFor(ZERO, c(10000)), "PAID");
    assert.equal(settlementStatusFor(c(-500), ZERO), "CREDIT");
  });
});

describe("FIFO allocation", () => {
  it("allocates $120 as October $50 + November $70 (spec §8.4, PAY-T07, PAY-T08)", () => {
    const position = computeFinancialPosition(SPEC_DUES, new Map());
    const lines = allocateFifo(position, c(12000));
    assert.deepEqual(lines.map((l) => [l.apartmentDueId, l.amountCents]), [["1", c(5000)], ["2", c(7000)]]);
  });

  it("full payment settles every due exactly (PAY-T04)", () => {
    const position = computeFinancialPosition(SPEC_DUES, new Map());
    const lines = allocateFifo(position, c(30000));
    assert.deepEqual(lines.map((l) => l.amountCents), [c(5000), c(10000), c(15000)]);
  });

  it("partial payments continue from the remaining amount (PAY-T05, PAY-T06)", () => {
    const position = computeFinancialPosition(SPEC_DUES, totals({ "1": { approvedPaymentCents: 4000 } }));
    const lines = allocateFifo(position, c(3000));
    assert.deepEqual(lines.map((l) => [l.apartmentDueId, l.amountCents]), [["1", c(1000)], ["2", c(2000)]]);
  });

  it("refuses excess cash and zero payments", () => {
    const position = computeFinancialPosition(SPEC_DUES, new Map());
    assert.equal(code(() => allocateFifo(position, c(30001))), "EXCESS_PAYMENT");
    assert.equal(code(() => allocateFifo(position, ZERO)), "INVALID_AMOUNT");
    const paid = computeFinancialPosition([due("1", "2026-10-01", 5000)], totals({ "1": { approvedPaymentCents: 5000 } }));
    assert.equal(code(() => allocateFifo(paid, c(1))), "NOTHING_PAYABLE");
  });

  it("reports 409 OUTSTANDING_CHANGED at approval time", () => {
    const position = computeFinancialPosition(SPEC_DUES, totals({ "1": { approvedPaymentCents: 5000 }, "2": { approvedPaymentCents: 10000 }, "3": { approvedPaymentCents: 15000 } }));
    assert.equal(code(() => allocateFifo(position, c(1), { stage: "approve" })), "NOTHING_PAYABLE");
  });
});

describe("manual allocation validation (§8.5)", () => {
  const position = computeFinancialPosition([...SPEC_DUES, due("4", "2026-12-01", -2000)], new Map());
  const line = (id: string, cents: number) => ({ apartmentDueId: id, amountCents: c(cents) });

  it("accepts a valid manual allocation and returns it in FIFO order (PAY-T09)", () => {
    const result = validateAllocations(position, c(12000), [line("3", 10000), line("2", 2000)]);
    assert.deepEqual(result.map((l) => l.apartmentDueId), ["2", "3"]);
  });

  it("rejects totals that differ from the payment amount (PAY-T10)", () => {
    assert.equal(code(() => validateAllocations(position, c(12000), [line("1", 5000), line("2", 6000)])), "ALLOCATION_TOTAL_MISMATCH");
  });

  it("rejects an allocation above the remaining amount (PAY-T11)", () => {
    assert.equal(code(() => validateAllocations(position, c(6000), [line("1", 6000)])), "ALLOCATION_EXCEEDS_REMAINING");
    assert.equal(code(() => validateAllocations(position, c(6000), [line("1", 6000)], { stage: "approve" })), "OUTSTANDING_CHANGED");
  });

  it("rejects dues that are not issued dues of this apartment (PAY-T12, PAY-T20)", () => {
    assert.equal(code(() => validateAllocations(position, c(100), [line("999", 100)])), "DUE_NOT_ELIGIBLE");
  });

  it("rejects cash allocated directly to a negative due (PAY-T13)", () => {
    assert.equal(code(() => validateAllocations(position, c(100), [line("4", 100)])), "DUE_NOT_POSITIVE");
  });

  it("rejects duplicates, zero amounts and empty allocations", () => {
    assert.equal(code(() => validateAllocations(position, c(200), [line("1", 100), line("1", 100)])), "DUPLICATE_DUE");
    assert.equal(code(() => validateAllocations(position, c(100), [line("1", 0), line("2", 100)])), "INVALID_ALLOCATION_AMOUNT");
    assert.equal(code(() => validateAllocations(position, c(100), [])), "NO_ALLOCATIONS");
  });

  it("applies the apartment-level credit cap to manual allocations too", () => {
    // Issued 30000 − 2000 credit = 28000 payable, even though positive dues remain 30000.
    assert.equal(code(() => validateAllocations(position, c(30000), [line("1", 5000), line("2", 10000), line("3", 15000)])), "EXCESS_PAYMENT");
  });
});

describe("reversal matching (PAY-18, PAY-T28)", () => {
  const original = { amountCents: c(8000), allocations: [{ apartmentDueId: "1", amountCents: c(5000) }, { apartmentDueId: "2", amountCents: c(3000) }] };
  it("accepts an exact copy in any order", () => {
    assert.equal(reversalMatchesOriginal(original, { amountCents: c(8000), allocations: [...original.allocations].reverse() }), true);
  });
  it("rejects different amounts, dues or partial reversals", () => {
    assert.equal(reversalMatchesOriginal(original, { amountCents: c(8000), allocations: [{ apartmentDueId: "1", amountCents: c(8000) }] }), false);
    assert.equal(reversalMatchesOriginal(original, { amountCents: c(5000), allocations: [{ apartmentDueId: "1", amountCents: c(5000) }] }), false);
    assert.equal(reversalMatchesOriginal(original, { amountCents: c(8000), allocations: [{ apartmentDueId: "1", amountCents: c(5000) }, { apartmentDueId: "3", amountCents: c(3000) }] }), false);
  });
});

describe("money helpers", () => {
  it("parses user input to integer cents without floating point", () => {
    assert.equal(parseMoneyInput("120"), c(12000));
    assert.equal(parseMoneyInput("120.5"), c(12050));
    assert.equal(parseMoneyInput("1,234.56"), c(123456));
    assert.equal(parseMoneyInput("0.1"), c(10));
    assert.equal(parseMoneyInput("-5"), null);
    assert.equal(parseMoneyInput("1.234"), null);
    assert.equal(parseMoneyInput("abc"), null);
  });
  it("accepts commas only as complete thousands groups", () => {
    assert.equal(parseMoneyInput("1,000"), c(100000));
    assert.equal(parseMoneyInput("12,500.5"), c(1250050));
    assert.equal(parseMoneyInput(" 1,234,567.89 "), c(123456789));
    assert.equal(parseMoneyInput("999,999,999,999.99"), BigInt("99999999999999"));
  });
  it("refuses ambiguous or malformed amounts instead of reinterpreting them", () => {
    for (const value of ["12,50", "1,,000", ",100", "100,", "1234,567", "1,00", "0,500", "1,000,00", "1.000,50", "1,234.5,6", "1 000",
      "12x34", "1e3", "1E3", "0x10", "+5", "-5", "5-", "$5", "5.", ".5", "1.2.3", "12.345", "007", "", " ", "NaN", "Infinity", "١٢"]) {
      assert.equal(parseMoneyInput(value), null, `"${value}" must be refused`);
    }
  });
  it("keeps the boundaries exact", () => {
    assert.equal(parseMoneyInput("0"), c(0)); // the form and the API refuse zero payments separately
    assert.equal(parseMoneyInput("0.01"), c(1));
    assert.equal(parseMoneyInput("1000000000"), MAX_PAYMENT_CENTS);
    assert.equal(parseMoneyInput("999999999999.99"), BigInt("99999999999999"));
    assert.equal(parseMoneyInput("1000000000000"), null);
  });
  it("formats cents", () => {
    assert.equal(formatCents(c(123456), "USD"), "$1,234.56");
    assert.equal(formatCents("-500", "USD"), "-$5.00");
    assert.equal(centsToInput(c(7005)), "70.05");
  });
});

describe("request validation", () => {
  const base = { apartmentId: "11", amountCents: "1000", paymentDate: "2026-12-01", idempotencyKey: "0b8f7c9e-3a1d-4c2b-9e8f-1a2b3c4d5e6f" };
  it("rejects zero and negative amounts (PAY-T02, PAY-T03)", () => {
    assert.equal(code(() => parseRecordInput({ ...base, amountCents: "0" })), "VALIDATION_ERROR");
    assert.equal(code(() => parseRecordInput({ ...base, amountCents: "-100" })), "VALIDATION_ERROR");
    assert.equal(code(() => parseRecordInput({ ...base, amountCents: "10.5" })), "VALIDATION_ERROR");
  });
  it("accepts only CASH and valid dates", () => {
    assert.equal(code(() => parseRecordInput({ ...base, paymentMethod: "CARD" })), "VALIDATION_ERROR");
    assert.equal(code(() => parseRecordInput({ ...base, paymentDate: "2026-02-30" })), "VALIDATION_ERROR");
    assert.equal(code(() => parseRecordInput({ ...base, paymentDate: "2999-01-01" })), "VALIDATION_ERROR");
    assert.equal(parseRecordInput(base).paymentMethod, "CASH");
  });
  it("requires an idempotency key and manual allocations in manual mode", () => {
    assert.equal(code(() => parseRecordInput({ ...base, idempotencyKey: undefined })), "VALIDATION_ERROR");
    assert.equal(code(() => parseRecordInput({ ...base, allocationMode: "MANUAL", allocations: [] })), "VALIDATION_ERROR");
  });
  it("requires rejection and self-approval reasons (PAY-T17, PAY-T32)", () => {
    assert.equal(code(() => parseRejectInput({ reason: "  " })), "VALIDATION_ERROR");
    assert.equal(code(() => parseRejectInput({})), "VALIDATION_ERROR");
    assert.equal(code(() => validateSelfApprovalReason(null)), "SELF_APPROVAL_REASON_REQUIRED");
    assert.equal(validateSelfApprovalReason("  Only admin in the building  "), "Only admin in the building");
  });
  it("validates list filters", () => {
    assert.equal(code(() => parseListFilters(new URLSearchParams("status=DONE"))), "VALIDATION_ERROR");
    assert.equal(code(() => parseListFilters(new URLSearchParams("dateFrom=2026-12-02&dateTo=2026-12-01"))), "VALIDATION_ERROR");
    assert.deepEqual(parseListFilters(new URLSearchParams("status=pending&entryType=reversal&pageSize=500")), {
      apartmentId: undefined,
      status: "PENDING",
      entryType: "REVERSAL",
      dateFrom: undefined,
      dateTo: undefined,
      page: 1,
      pageSize: 100,
    });
  });
});
