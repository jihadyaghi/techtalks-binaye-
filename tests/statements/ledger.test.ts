import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  calculateStatementLedger,
  sortStatementTransactions,
} from "../../src/lib/statements/ledger";

import type {
  StatementTransaction,
  StatementTransactionType,
} from "../../src/lib/statements/types";
function transaction(
  id: string,
  type: StatementTransactionType,
  amount: string,
  postedAt = "2026-12-10 10:00:00.000000"
): StatementTransaction {
  return {
    id: `${type}:${id}`,
    sourceId: id,
    type,
    description: `${type} transaction`,
    postedAt,
    transactionDate: "2026-12-10",
    billingMonth: "2026-12-01",
    originDate: "2026-12-10",
    signedAmountCents: amount,
    relatedRecordId: null,
  };
}

describe("Statement ledger calculations", () => {
  it("preserves opening balance when there are no transactions", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "5000",
      transactions: [],
    });

    assert.equal(result.entries.length, 0);
    assert.equal(result.totals.openingBalanceCents, "5000");
    assert.equal(result.totals.closingBalanceCents, "5000");
    assert.equal(result.totals.totalDebitsCents, "0");
    assert.equal(result.totals.totalCreditsCents, "0");
  });

  it("returns zero balances for an empty statement", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "0",
      transactions: [],
    });

    assert.equal(result.totals.closingBalanceCents, "0");
  });

  it("adds issued dues to the balance", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "0",
      transactions: [
        transaction("1", "DUE", "10000"),
      ],
    });

    assert.equal(result.totals.issuedDuesCents, "10000");
    assert.equal(result.totals.closingBalanceCents, "10000");
    assert.equal(result.entries[0].debitCents, "10000");
    assert.equal(result.entries[0].creditCents, "0");
  });

  it("subtracts approved payments from the balance", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "10000",
      transactions: [
        transaction("1", "PAYMENT", "-4000"),
      ],
    });

    assert.equal(result.totals.approvedPaymentsCents, "4000");
    assert.equal(result.totals.closingBalanceCents, "6000");
    assert.equal(result.entries[0].creditCents, "4000");
    assert.equal(result.entries[0].debitCents, "0");
  });

  it("adds approved payment reversals to the balance", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "0",
      transactions: [
        transaction("1", "REVERSAL", "3000"),
      ],
    });

    assert.equal(result.totals.approvedReversalsCents, "3000");
    assert.equal(result.totals.netApprovedPaymentsCents, "-3000");
    assert.equal(result.totals.closingBalanceCents, "3000");
  });

  it("handles positive financial adjustments", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "5000",
      transactions: [
        transaction("1", "ADJUSTMENT", "2000"),
      ],
    });

    assert.equal(result.totals.signedAdjustmentsCents, "2000");
    assert.equal(result.totals.closingBalanceCents, "7000");
  });

  it("handles negative financial adjustments", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "5000",
      transactions: [
        transaction("1", "ADJUSTMENT", "-2000"),
      ],
    });

    assert.equal(result.totals.signedAdjustmentsCents, "-2000");
    assert.equal(result.totals.closingBalanceCents, "3000");
  });

  it("preserves an opening credit balance", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "-3000",
      transactions: [
        transaction("1", "DUE", "1000"),
      ],
    });

    assert.equal(result.totals.closingBalanceCents, "-2000");
  });

  it("reconciles a complete financial workflow", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "5000",
      transactions: [
        transaction("1", "DUE", "10000"),
        transaction("2", "ADJUSTMENT", "-1000"),
        transaction("3", "PAYMENT", "-6000"),
        transaction("4", "REVERSAL", "2000"),
      ],
    });

    assert.deepEqual(result.totals, {
      openingBalanceCents: "5000",
      issuedDuesCents: "10000",
      signedAdjustmentsCents: "-1000",
      approvedPaymentsCents: "6000",
      approvedReversalsCents: "2000",
      netApprovedPaymentsCents: "4000",
      totalDebitsCents: "12000",
      totalCreditsCents: "7000",
      closingBalanceCents: "10000",
    });

    assert.deepEqual(
      result.entries.map((entry) => entry.runningBalanceCents),
      ["15000", "14000", "8000", "10000"]
    );
  });

  it("handles large amounts without losing precision", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "9007199254740993",
      transactions: [
        transaction("1", "DUE", "100"),
        transaction("2", "PAYMENT", "-50"),
      ],
    });

    assert.equal(
      result.totals.closingBalanceCents,
      "9007199254741043"
    );
  });
});

describe("Statement transaction ordering", () => {
  it("sorts transactions chronologically", () => {
    const result = sortStatementTransactions([
      transaction(
        "2",
        "PAYMENT",
        "-1000",
        "2026-12-12 10:00:00.000000"
      ),
      transaction(
        "1",
        "DUE",
        "5000",
        "2026-12-01 10:00:00.000000"
      ),
    ]);

    assert.deepEqual(
      result.map((entry) => entry.sourceId),
      ["1", "2"]
    );
  });

  it("uses deterministic transaction type ordering", () => {
    const result = sortStatementTransactions([
      transaction("4", "REVERSAL", "100"),
      transaction("3", "PAYMENT", "-100"),
      transaction("2", "ADJUSTMENT", "-100"),
      transaction("1", "DUE", "1000"),
    ]);

    assert.deepEqual(
      result.map((entry) => entry.type),
      ["DUE", "ADJUSTMENT", "PAYMENT", "REVERSAL"]
    );
  });

  it("sorts numeric source IDs numerically", () => {
    const result = sortStatementTransactions([
      transaction("10", "DUE", "100"),
      transaction("2", "DUE", "100"),
      transaction("1", "DUE", "100"),
    ]);

    assert.deepEqual(
      result.map((entry) => entry.sourceId),
      ["1", "2", "10"]
    );
  });

  it("supports synthetic historical adjustment IDs", () => {
    const result = calculateStatementLedger({
      openingBalanceCents: "1000",
      transactions: [
        transaction(
          "historical-adjustment:2026-12-10",
          "ADJUSTMENT",
          "-200"
        ),
        transaction("2", "ADJUSTMENT", "100"),
      ],
    });

    assert.equal(result.entries.length, 2);
    assert.equal(result.totals.closingBalanceCents, "900");
  });

  it("does not mutate the original transaction order", () => {
    const input = [
      transaction("10", "DUE", "100"),
      transaction("1", "DUE", "100"),
    ];

    sortStatementTransactions(input);

    assert.deepEqual(
      input.map((entry) => entry.sourceId),
      ["10", "1"]
    );
  });
});

describe("Statement financial integrity", () => {
  it("rejects duplicate transaction IDs", () => {
    const item = transaction("1", "DUE", "1000");

    assert.throws(() =>
      calculateStatementLedger({
        openingBalanceCents: "0",
        transactions: [item, item],
      })
    );
  });

  it("rejects negative regular dues", () => {
    assert.throws(() =>
      calculateStatementLedger({
        openingBalanceCents: "0",
        transactions: [
          transaction("1", "DUE", "-1000"),
        ],
      })
    );
  });

  it("rejects positive payments", () => {
    assert.throws(() =>
      calculateStatementLedger({
        openingBalanceCents: "0",
        transactions: [
          transaction("1", "PAYMENT", "1000"),
        ],
      })
    );
  });

  it("rejects zero payments", () => {
    assert.throws(() =>
      calculateStatementLedger({
        openingBalanceCents: "0",
        transactions: [
          transaction("1", "PAYMENT", "0"),
        ],
      })
    );
  });

  it("rejects negative reversals", () => {
    assert.throws(() =>
      calculateStatementLedger({
        openingBalanceCents: "0",
        transactions: [
          transaction("1", "REVERSAL", "-1000"),
        ],
      })
    );
  });

  it("rejects zero reversals", () => {
    assert.throws(() =>
      calculateStatementLedger({
        openingBalanceCents: "0",
        transactions: [
          transaction("1", "REVERSAL", "0"),
        ],
      })
    );
  });

  it("rejects decimal transaction amounts", () => {
    assert.throws(() =>
      calculateStatementLedger({
        openingBalanceCents: "0",
        transactions: [
          transaction("1", "DUE", "10.50"),
        ],
      })
    );
  });

  it("rejects invalid opening balances", () => {
    assert.throws(() =>
      calculateStatementLedger({
        openingBalanceCents: "invalid",
        transactions: [],
      })
    );
  });
});