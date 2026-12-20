import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PoolConnection } from "mysql2/promise";

import {
  getCollectionRate,
} from "@/lib/financial/collection-repository";

import type {
  FinancialPeriod,
} from "@/lib/financial/types";

type CollectionRow = {
  due_id: string;
  due_cents: string;
  allocated_cents: string;
};

const PERIOD: FinancialPeriod = {
  year: 2026,
  month: 12,
  billingMonth: "2026-12-01",
  dateFrom: "2026-12-01",
  dateToExclusive: "2027-01-01",
};

function mockConnection(rows: CollectionRow[]) {
  const calls: {
    sql: string;
    params: unknown[];
  }[] = [];

  const connection = {
    async execute(
      sql: string,
      params: unknown[]
    ) {
      calls.push({ sql, params });

      return [rows, []];
    },
  } as unknown as PoolConnection;

  return { connection, calls };
}

function due(
  id: string,
  amount: string,
  allocated: string
): CollectionRow {
  return {
    due_id: id,
    due_cents: amount,
    allocated_cents: allocated,
  };
}

describe("Financial collection rate", () => {
  it("returns null when no eligible dues exist", async () => {
    const { connection } = mockConnection([]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.deepEqual(result, {
      eligibleDuesCents: "0",
      effectiveAllocatedCents: "0",
      percentage: null,
    });
  });

  it("returns zero percent when nothing is collected", async () => {
    const { connection } = mockConnection([
      due("1", "10000", "0"),
    ]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.equal(result.percentage, 0);
  });

  it("calculates partial collection correctly", async () => {
    const { connection } = mockConnection([
      due("1", "10000", "4000"),
    ]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.deepEqual(result, {
      eligibleDuesCents: "10000",
      effectiveAllocatedCents: "4000",
      percentage: 40,
    });
  });

  it("returns 100 percent for fully collected dues", async () => {
    const { connection } = mockConnection([
      due("1", "10000", "10000"),
    ]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.equal(result.percentage, 100);
  });

  it("aggregates multiple apartment dues", async () => {
    const { connection } = mockConnection([
      due("1", "10000", "10000"),
      due("2", "20000", "5000"),
      due("3", "10000", "0"),
    ]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.deepEqual(result, {
      eligibleDuesCents: "40000",
      effectiveAllocatedCents: "15000",
      percentage: 37.5,
    });
  });

  it("uses weighted totals instead of averaging percentages", async () => {
    const { connection } = mockConnection([
      due("1", "10000", "10000"),
      due("2", "90000", "0"),
    ]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.equal(result.percentage, 10);
  });

  it("rounds percentages to two decimal places", async () => {
    const { connection } = mockConnection([
      due("1", "3", "1"),
    ]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.equal(result.percentage, 33.33);
  });

  it("rounds recurring percentages correctly", async () => {
    const { connection } = mockConnection([
      due("1", "3", "2"),
    ]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.equal(result.percentage, 66.67);
  });

  it("uses net allocations after reversals", async () => {
    // Simulates an approved payment of 8000
    // minus an approved reversal of 3000.

    const { connection } = mockConnection([
      due("1", "10000", "5000"),
    ]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.equal(
      result.effectiveAllocatedCents,
      "5000"
    );

    assert.equal(result.percentage, 50);
  });

  it("handles large amounts without precision loss", async () => {
    const { connection } = mockConnection([
      due(
        "1",
        "900719925474099300",
        "450359962737049650"
      ),
    ]);

    const result = await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.equal(result.percentage, 50);

    assert.equal(
      result.eligibleDuesCents,
      "900719925474099300"
    );
  });
});

describe("Collection rate financial integrity", () => {
  it("rejects allocations greater than the due", async () => {
    const { connection } = mockConnection([
      due("1", "10000", "11000"),
    ]);

    await assert.rejects(() =>
      getCollectionRate(
        connection,
        "1",
        PERIOD
      )
    );
  });

  it("rejects negative net allocations", async () => {
    const { connection } = mockConnection([
      due("1", "10000", "-1000"),
    ]);

    await assert.rejects(() =>
      getCollectionRate(
        connection,
        "1",
        PERIOD
      )
    );
  });

  it("rejects zero eligible dues returned by the query", async () => {
    const { connection } = mockConnection([
      due("1", "0", "0"),
    ]);

    await assert.rejects(() =>
      getCollectionRate(
        connection,
        "1",
        PERIOD
      )
    );
  });

  it("rejects negative eligible dues returned by the query", async () => {
    const { connection } = mockConnection([
      due("1", "-10000", "0"),
    ]);

    await assert.rejects(() =>
      getCollectionRate(
        connection,
        "1",
        PERIOD
      )
    );
  });

  it("rejects invalid monetary values", async () => {
    const { connection } = mockConnection([
      due("1", "invalid", "0"),
    ]);

    await assert.rejects(() =>
      getCollectionRate(
        connection,
        "1",
        PERIOD
      )
    );
  });
});

describe("Collection rate repository query", () => {
  it("passes the building ID and selected billing month", async () => {
    const { connection, calls } =
      mockConnection([]);

    await getCollectionRate(
      connection,
      "42",
      PERIOD
    );

    assert.equal(calls.length, 1);

    assert.deepEqual(
      calls[0].params,
      ["42", "2026-12-01"]
    );
  });

  it("includes issued positive dues filters in the query", async () => {
    const { connection, calls } =
      mockConnection([]);

    await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.match(
      calls[0].sql,
      /b\.status\s*=\s*'ISSUED'/
    );

    assert.match(
      calls[0].sql,
      /d\.amount_cents\s*>\s*0/
    );

    assert.match(
      calls[0].sql,
      /d\.building_id\s*=\s*\?/
    );
  });

  it("includes approved payments and reversals in the query", async () => {
    const { connection, calls } =
      mockConnection([]);

    await getCollectionRate(
      connection,
      "1",
      PERIOD
    );

    assert.match(
      calls[0].sql,
      /p\.status\s*=\s*'APPROVED'/
    );

    assert.match(
      calls[0].sql,
      /p\.entry_type\s*=\s*'PAYMENT'/
    );

    assert.match(
      calls[0].sql,
      /p\.entry_type\s*=\s*'REVERSAL'/
    );
  });
});