import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  calculateBuildingPosition,
  calculateSettlementStatistics,
} from "@/lib/financial/calculations";

import type {
  FinancialApartmentRow,
  FinancialSettlementStatus,
} from "@/lib/financial/types";

function apartment(
  id: string,
  issued: string,
  paid: string,
  settlementStatus: FinancialSettlementStatus
): FinancialApartmentRow {
  const balance = BigInt(issued) - BigInt(paid);
  const zero = BigInt(0);

  return {
    apartmentId: id,
    apartmentNumber: id,
    totalIssuedCents: issued,
    totalConfirmedPaidCents: paid,
    balanceCents: balance.toString(),
    outstandingCents:
      balance > zero ? balance.toString() : "0",
    creditCents:
      balance < zero ? (-balance).toString() : "0",
    settlementStatus,
  };
}

describe("Building financial position", () => {
  it("returns zero totals for an empty building", () => {
    const result = calculateBuildingPosition([]);

    assert.deepEqual(result, {
      totalIssuedDuesCents: "0",
      totalNetPaymentsCents: "0",
      totalOutstandingCents: "0",
      totalCreditsCents: "0",
      netReceivableCents: "0",
    });
  });

  it("calculates an unpaid apartment balance", () => {
    const result = calculateBuildingPosition([
      apartment("1", "10000", "0", "UNPAID"),
    ]);

    assert.equal(
      result.totalIssuedDuesCents,
      "10000"
    );

    assert.equal(
      result.totalOutstandingCents,
      "10000"
    );

    assert.equal(
      result.netReceivableCents,
      "10000"
    );
  });

  it("calculates a partially paid apartment", () => {
    const result = calculateBuildingPosition([
      apartment(
        "1",
        "10000",
        "4000",
        "PARTIALLY_PAID"
      ),
    ]);

    assert.equal(
      result.totalNetPaymentsCents,
      "4000"
    );

    assert.equal(
      result.totalOutstandingCents,
      "6000"
    );
  });

  it("returns zero outstanding for a fully paid apartment", () => {
    const result = calculateBuildingPosition([
      apartment("1", "10000", "10000", "PAID"),
    ]);

    assert.equal(
      result.totalOutstandingCents,
      "0"
    );

    assert.equal(
      result.netReceivableCents,
      "0"
    );
  });

  it("calculates apartment credits correctly", () => {
    const result = calculateBuildingPosition([
      apartment("1", "8000", "10000", "CREDIT"),
    ]);

    assert.equal(
      result.totalCreditsCents,
      "2000"
    );

    assert.equal(
      result.totalOutstandingCents,
      "0"
    );

    assert.equal(
      result.netReceivableCents,
      "-2000"
    );
  });

  it("keeps outstanding balances and credits separate", () => {
    const result = calculateBuildingPosition([
      apartment("1", "10000", "0", "UNPAID"),
      apartment("2", "8000", "10000", "CREDIT"),
    ]);

    assert.equal(
      result.totalOutstandingCents,
      "10000"
    );

    assert.equal(
      result.totalCreditsCents,
      "2000"
    );

    assert.equal(
      result.netReceivableCents,
      "8000"
    );
  });

  it("aggregates multiple apartment balances", () => {
    const result = calculateBuildingPosition([
      apartment("1", "10000", "10000", "PAID"),

      apartment(
        "2",
        "15000",
        "5000",
        "PARTIALLY_PAID"
      ),

      apartment("3", "20000", "0", "UNPAID"),

      apartment("4", "8000", "10000", "CREDIT"),

      apartment("5", "0", "0", "NO_DUES"),
    ]);

    assert.deepEqual(result, {
      totalIssuedDuesCents: "53000",
      totalNetPaymentsCents: "25000",
      totalOutstandingCents: "30000",
      totalCreditsCents: "2000",
      netReceivableCents: "28000",
    });
  });

  it("supports negative issued dues from adjustments", () => {
    const result = calculateBuildingPosition([
      apartment("1", "-5000", "0", "CREDIT"),
    ]);

    assert.equal(
      result.totalIssuedDuesCents,
      "-5000"
    );

    assert.equal(
      result.totalCreditsCents,
      "5000"
    );

    assert.equal(
      result.netReceivableCents,
      "-5000"
    );
  });

  it("handles large amounts without precision loss", () => {
    const result = calculateBuildingPosition([
      apartment(
        "1",
        "9007199254740993",
        "100",
        "PARTIALLY_PAID"
      ),
    ]);

    assert.equal(
      result.netReceivableCents,
      "9007199254740893"
    );
  });

  it("rejects inconsistent apartment balances", () => {
    const invalidApartment = {
      ...apartment(
        "1",
        "10000",
        "4000",
        "PARTIALLY_PAID"
      ),
      balanceCents: "9999",
    };

    assert.throws(() =>
      calculateBuildingPosition([
        invalidApartment,
      ])
    );
  });

  it("rejects invalid monetary values", () => {
    const invalidApartment = {
      ...apartment("1", "10000", "0", "UNPAID"),
      totalIssuedCents: "invalid",
    };

    assert.throws(() =>
      calculateBuildingPosition([
        invalidApartment,
      ])
    );
  });

  it("does not mutate apartment input data", () => {
    const apartments = [
      apartment("1", "10000", "0", "UNPAID"),
    ];

    const original = structuredClone(apartments);

    calculateBuildingPosition(apartments);

    assert.deepEqual(apartments, original);
  });
});

describe("Building settlement statistics", () => {
  it("returns zero statistics for an empty building", () => {
    const result =
      calculateSettlementStatistics([]);

    assert.deepEqual(result, {
      paid: 0,
      partiallyPaid: 0,
      unpaid: 0,
      credit: 0,
      noDues: 0,
    });
  });

  it("counts every settlement status correctly", () => {
    const result = calculateSettlementStatistics([
      apartment("1", "10000", "10000", "PAID"),

      apartment(
        "2",
        "10000",
        "5000",
        "PARTIALLY_PAID"
      ),

      apartment("3", "10000", "0", "UNPAID"),

      apartment("4", "8000", "10000", "CREDIT"),

      apartment("5", "0", "0", "NO_DUES"),
    ]);

    assert.deepEqual(result, {
      paid: 1,
      partiallyPaid: 1,
      unpaid: 1,
      credit: 1,
      noDues: 1,
    });
  });

  it("counts multiple apartments with the same status", () => {
    const result = calculateSettlementStatistics([
      apartment("1", "10000", "0", "UNPAID"),
      apartment("2", "20000", "0", "UNPAID"),
      apartment("3", "30000", "0", "UNPAID"),
    ]);

    assert.equal(result.unpaid, 3);
    assert.equal(result.paid, 0);
  });

  it("reconciles settlement counts with apartment count", () => {
    const apartments = [
      apartment("1", "10000", "10000", "PAID"),
      apartment("2", "10000", "0", "UNPAID"),
      apartment("3", "0", "0", "NO_DUES"),
    ];

    const result =
      calculateSettlementStatistics(apartments);

    const total =
      result.paid +
      result.partiallyPaid +
      result.unpaid +
      result.credit +
      result.noDues;

    assert.equal(total, apartments.length);
  });

  it("rejects unknown settlement statuses", () => {
    const invalidApartment = {
      ...apartment("1", "10000", "0", "UNPAID"),

      settlementStatus:
        "UNKNOWN" as FinancialSettlementStatus,
    };

    assert.throws(() =>
      calculateSettlementStatistics([
        invalidApartment,
      ])
    );
  });
});