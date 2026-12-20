import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  protectResidentFinancialPosition,
  protectResidentStatementTransactions,
  protectResidentStatementEntries,
  getResidentSettlementStatus,
} from "@/lib/statements/privacy";

import {
  calculateStatementLedger,
} from "@/lib/statements/ledger";

import type {
  StatementTransaction,
  StatementFinancialPosition,
} from "@/lib/statements/types";

const AUTHORIZED_FROM = "2026-12-01";

function transaction(
  overrides: Partial<StatementTransaction> = {}
): StatementTransaction {
  return {
    id: "PAYMENT:100",
    sourceId: "100",
    type: "PAYMENT",
    description: "Approved payment",
    postedAt: "2026-12-10 10:00:00.000000",
    transactionDate: "2026-12-10",
    billingMonth: null,
    originDate: "2026-12-10",
    signedAmountCents: "-2000",
    relatedRecordId: null,
    ...overrides,
  };
}

describe("Resident financial position privacy", () => {
  const position: StatementFinancialPosition = {
    totalIssuedDuesCents: "50000",
    totalNetPaymentsCents: "35000",
    balanceCents: "15000",
    outstandingCents: "15000",
    availableCreditCents: "0",
    settlementStatus: "PARTIALLY_PAID",
  };

  it("hides lifetime issued dues", () => {
    const result =
      protectResidentFinancialPosition(position);

    assert.equal(result.totalIssuedDuesCents, null);
  });

  it("hides lifetime approved payments", () => {
    const result =
      protectResidentFinancialPosition(position);

    assert.equal(result.totalNetPaymentsCents, null);
  });

  it("preserves the current apartment balance", () => {
    const result =
      protectResidentFinancialPosition(position);

    assert.equal(result.balanceCents, "15000");
    assert.equal(result.outstandingCents, "15000");
    assert.equal(result.availableCreditCents, "0");
  });

  it("does not mutate the original financial position", () => {
    protectResidentFinancialPosition(position);

    assert.equal(
      position.totalIssuedDuesCents,
      "50000"
    );

    assert.equal(
      position.totalNetPaymentsCents,
      "35000"
    );
  });
});

describe("Historical transaction privacy", () => {
  it("preserves transactions within the authorized period", () => {
    const current = transaction();

    const result =
      protectResidentStatementTransactions(
        [current],
        AUTHORIZED_FROM
      );

    assert.deepEqual(result, [current]);
  });

  it("includes transactions originating on the assignment start date", () => {
    const current = transaction({
      originDate: AUTHORIZED_FROM,
    });

    const result =
      protectResidentStatementTransactions(
        [current],
        AUTHORIZED_FROM
      );

    assert.deepEqual(result, [current]);
  });

  it("converts historical payments into balance adjustments", () => {
    const historical = transaction({
      originDate: "2026-11-20",
      description: "Previous resident payment",
    });

    const result =
      protectResidentStatementTransactions(
        [historical],
        AUTHORIZED_FROM
      );

    assert.equal(result.length, 1);
    assert.equal(result[0].type, "ADJUSTMENT");

    assert.equal(
      result[0].description,
      "Previous balance adjustment"
    );

    assert.equal(
      result[0].signedAmountCents,
      "-2000"
    );
  });

  it("protects historical payment reversals", () => {
    const reversal = transaction({
      id: "REVERSAL:200",
      sourceId: "200",
      type: "REVERSAL",
      originDate: "2026-11-15",
      signedAmountCents: "2000",
      relatedRecordId: "100",
    });

    const result =
      protectResidentStatementTransactions(
        [reversal],
        AUTHORIZED_FROM
      );

    assert.equal(result[0].type, "ADJUSTMENT");
    assert.equal(result[0].signedAmountCents, "2000");
    assert.equal(result[0].relatedRecordId, null);
  });

  it("treats missing origin dates as historical", () => {
    const unknown = transaction({
      originDate: undefined,
    });

    const result =
      protectResidentStatementTransactions(
        [unknown],
        AUTHORIZED_FROM
      );

    assert.equal(result[0].type, "ADJUSTMENT");
  });

  it("aggregates historical transactions posted on the same day", () => {
    const result =
      protectResidentStatementTransactions(
        [
          transaction({
            id: "PAYMENT:1",
            sourceId: "1",
            originDate: "2026-11-10",
            signedAmountCents: "-2000",
          }),
          transaction({
            id: "PAYMENT:2",
            sourceId: "2",
            originDate: "2026-11-15",
            signedAmountCents: "-3000",
          }),
        ],
        AUTHORIZED_FROM
      );

    assert.equal(result.length, 1);
    assert.equal(result[0].signedAmountCents, "-5000");
  });

  it("omits historical adjustments with a zero net amount", () => {
    const result =
      protectResidentStatementTransactions(
        [
          transaction({
            originDate: "2026-11-10",
            signedAmountCents: "-2000",
          }),
          transaction({
            id: "REVERSAL:2",
            sourceId: "2",
            type: "REVERSAL",
            originDate: "2026-11-10",
            signedAmountCents: "2000",
          }),
        ],
        AUTHORIZED_FROM
      );

    assert.equal(result.length, 0);
  });

  it("keeps historical adjustments from different days separate", () => {
    const result =
      protectResidentStatementTransactions(
        [
          transaction({
            originDate: "2026-11-10",
            postedAt: "2026-12-10 10:00:00.000000",
          }),
          transaction({
            id: "PAYMENT:2",
            sourceId: "2",
            originDate: "2026-11-15",
            postedAt: "2026-12-11 10:00:00.000000",
          }),
        ],
        AUTHORIZED_FROM
      );

    assert.equal(result.length, 2);
    assert.notEqual(result[0].id, result[1].id);
  });

  it("removes historical record metadata", () => {
    const result =
      protectResidentStatementTransactions(
        [
          transaction({
            originDate: "2026-11-10",
            transactionDate: "2026-11-10",
            billingMonth: "2026-11-01",
            relatedRecordId: "999",
          }),
        ],
        AUTHORIZED_FROM
      );

    assert.equal(result[0].transactionDate, null);
    assert.equal(result[0].billingMonth, null);
    assert.equal(result[0].relatedRecordId, null);
    assert.notEqual(result[0].sourceId, "100");
  });

  it("preserves the closing balance after privacy protection", () => {
    const transactions = [
      transaction({
        id: "DUE:1",
        sourceId: "1",
        type: "DUE",
        signedAmountCents: "10000",
      }),
      transaction({
        id: "PAYMENT:2",
        sourceId: "2",
        originDate: "2026-11-15",
        signedAmountCents: "-3000",
      }),
      transaction({
        id: "PAYMENT:3",
        sourceId: "3",
        signedAmountCents: "-2000",
      }),
    ];

    const managementLedger =
      calculateStatementLedger({
        openingBalanceCents: "5000",
        transactions,
      });

    const protectedTransactions =
      protectResidentStatementTransactions(
        transactions,
        AUTHORIZED_FROM
      );

    const residentLedger =
      calculateStatementLedger({
        openingBalanceCents: "5000",
        transactions: protectedTransactions,
      });

    assert.equal(
      managementLedger.totals.closingBalanceCents,
      "10000"
    );

    assert.equal(
      residentLedger.totals.closingBalanceCents,
      managementLedger.totals.closingBalanceCents
    );
  });
});

describe("Resident statement entry privacy", () => {
  it("replaces internal record identifiers", () => {
    const ledger = calculateStatementLedger({
      openingBalanceCents: "5000",
      transactions: [transaction()],
    });

    const result =
      protectResidentStatementEntries(
        ledger.entries
      );

    assert.equal(result[0].id, "statement-entry:1");
    assert.equal(result[0].sourceId, "statement-entry:1");
  });

  it("removes linked record IDs and transaction metadata", () => {
    const ledger = calculateStatementLedger({
      openingBalanceCents: "5000",
      transactions: [
        transaction({
          billingMonth: "2026-12-01",
          relatedRecordId: "999",
        }),
      ],
    });

    const result =
      protectResidentStatementEntries(
        ledger.entries
      );

    assert.equal(result[0].relatedRecordId, null);
    assert.equal(result[0].transactionDate, null);
    assert.equal(result[0].billingMonth, null);
  });

  it("preserves financial amounts and running balances", () => {
    const ledger = calculateStatementLedger({
      openingBalanceCents: "5000",
      transactions: [transaction()],
    });

    const result =
      protectResidentStatementEntries(
        ledger.entries
      );

    assert.equal(result[0].debitCents, "0");
    assert.equal(result[0].creditCents, "2000");
    assert.equal(result[0].signedAmountCents, "-2000");
    assert.equal(result[0].runningBalanceCents, "3000");
  });

  it("does not mutate the original ledger entries", () => {
    const ledger = calculateStatementLedger({
      openingBalanceCents: "5000",
      transactions: [transaction()],
    });

    protectResidentStatementEntries(
      ledger.entries
    );

    assert.equal(ledger.entries[0].id, "PAYMENT:100");
    assert.equal(ledger.entries[0].sourceId, "100");
  });
});
describe("Resident settlement privacy", () => {
  it("returns outstanding for a positive balance", () => {
    assert.equal(
      getResidentSettlementStatus("15000"),
      "OUTSTANDING"
    );
  });

  it("returns settled for a zero balance", () => {
    assert.equal(
      getResidentSettlementStatus("0"),
      "SETTLED"
    );
  });

  it("returns credit for a negative balance", () => {
    assert.equal(
      getResidentSettlementStatus("-5000"),
      "CREDIT"
    );
  });

  it("does not expose historical payment status", () => {
    const position: StatementFinancialPosition = {
      totalIssuedDuesCents: "50000",
      totalNetPaymentsCents: "35000",
      balanceCents: "15000",
      outstandingCents: "15000",
      availableCreditCents: "0",
      settlementStatus: "PARTIALLY_PAID",
    };

    const result =
      protectResidentFinancialPosition(position);

    assert.equal(
      result.settlementStatus,
      "OUTSTANDING"
    );

    assert.equal(result.totalIssuedDuesCents, null);
    assert.equal(result.totalNetPaymentsCents, null);
  });

  it("does not distinguish unpaid from partially paid residents", () => {
    const position: StatementFinancialPosition = {
      totalIssuedDuesCents: "15000",
      totalNetPaymentsCents: "0",
      balanceCents: "15000",
      outstandingCents: "15000",
      availableCreditCents: "0",
      settlementStatus: "UNPAID",
    };

    const result =
      protectResidentFinancialPosition(position);

    assert.equal(
      result.settlementStatus,
      "OUTSTANDING"
    );
  });
});