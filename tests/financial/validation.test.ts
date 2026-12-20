import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  parseFinancialPeriod,
  parseFinancialDateRange,
  parseFinancialPagination,
  parseFinancialActivityFilters,
  parseOptionalApartmentId,
} from "@/lib/financial/validation";

const NOW = new Date("2026-12-18T12:00:00Z");

function params(query = ""): URLSearchParams {
  return new URLSearchParams(query);
}

describe("Financial period validation", () => {
  it("defaults to the current UTC month", () => {
    assert.deepEqual(
      parseFinancialPeriod(params(), NOW),
      {
        year: 2026,
        month: 12,
        billingMonth: "2026-12-01",
        dateFrom: "2026-12-01",
        dateToExclusive: "2027-01-01",
      }
    );
  });

  it("accepts a valid year and month", () => {
    assert.deepEqual(
      parseFinancialPeriod(
        params("year=2026&month=5"),
        NOW
      ),
      {
        year: 2026,
        month: 5,
        billingMonth: "2026-05-01",
        dateFrom: "2026-05-01",
        dateToExclusive: "2026-06-01",
      }
    );
  });

  it("handles December to January rollover", () => {
    const result = parseFinancialPeriod(
      params("year=2025&month=12"),
      NOW
    );

    assert.equal(
      result.dateToExclusive,
      "2026-01-01"
    );
  });

  it("handles February in a leap year", () => {
    const result = parseFinancialPeriod(
      params("year=2024&month=2"),
      NOW
    );

    assert.equal(result.dateFrom, "2024-02-01");
    assert.equal(
      result.dateToExclusive,
      "2024-03-01"
    );
  });

  for (const month of [
    "0",
    "13",
    "-1",
    "1.5",
    "abc",
  ]) {
    it(`rejects invalid month ${month}`, () => {
      assert.throws(() =>
        parseFinancialPeriod(
          params(`month=${month}`),
          NOW
        )
      );
    });
  }

  for (const year of [
    "1999",
    "2100",
    "abc",
    "2026.5",
  ]) {
    it(`rejects invalid year ${year}`, () => {
      assert.throws(() =>
        parseFinancialPeriod(
          params(`year=${year}`),
          NOW
        )
      );
    });
  }

  it("rejects duplicate year parameters", () => {
    assert.throws(() =>
      parseFinancialPeriod(
        params("year=2025&year=2026"),
        NOW
      )
    );
  });

  it("rejects duplicate month parameters", () => {
    assert.throws(() =>
      parseFinancialPeriod(
        params("month=1&month=2"),
        NOW
      )
    );
  });
});

describe("Financial date range validation", () => {
  it("accepts an empty optional date range", () => {
    assert.deepEqual(
      parseFinancialDateRange(params()),
      {
        dateFrom: undefined,
        dateToExclusive: undefined,
      }
    );
  });

  it("accepts a valid date range", () => {
    assert.deepEqual(
      parseFinancialDateRange(
        params(
          "dateFrom=2026-12-01&dateToExclusive=2027-01-01"
        )
      ),
      {
        dateFrom: "2026-12-01",
        dateToExclusive: "2027-01-01",
      }
    );
  });

  it("accepts a start date without an end date", () => {
    const result = parseFinancialDateRange(
      params("dateFrom=2026-12-01")
    );

    assert.equal(result.dateFrom, "2026-12-01");
    assert.equal(result.dateToExclusive, undefined);
  });

  it("accepts an end date without a start date", () => {
    const result = parseFinancialDateRange(
      params("dateToExclusive=2027-01-01")
    );

    assert.equal(result.dateFrom, undefined);

    assert.equal(
      result.dateToExclusive,
      "2027-01-01"
    );
  });

  it("accepts a valid leap day", () => {
    const result = parseFinancialDateRange(
      params("dateFrom=2024-02-29")
    );

    assert.equal(result.dateFrom, "2024-02-29");
  });

  for (const date of [
    "2026-02-29",
    "2026-02-30",
    "2026-04-31",
    "2026-13-01",
    "2026-00-01",
    "18-12-2026",
    "invalid",
  ]) {
    it(`rejects invalid calendar date ${date}`, () => {
      assert.throws(() =>
        parseFinancialDateRange(
          params(`dateFrom=${date}`)
        )
      );
    });
  }

  it("rejects identical start and end dates", () => {
    assert.throws(() =>
      parseFinancialDateRange(
        params(
          "dateFrom=2026-12-01&dateToExclusive=2026-12-01"
        )
      )
    );
  });

  it("rejects an end date before the start date", () => {
    assert.throws(() =>
      parseFinancialDateRange(
        params(
          "dateFrom=2026-12-20&dateToExclusive=2026-12-01"
        )
      )
    );
  });

  it("rejects duplicate date parameters", () => {
    assert.throws(() =>
      parseFinancialDateRange(
        params(
          "dateFrom=2026-12-01&dateFrom=2026-12-02"
        )
      )
    );
  });
});

describe("Financial pagination validation", () => {
  it("returns default pagination", () => {
    assert.deepEqual(
      parseFinancialPagination(params()),
      {
        page: 1,
        pageSize: 20,
      }
    );
  });

  it("accepts custom pagination", () => {
    assert.deepEqual(
      parseFinancialPagination(
        params("page=3&pageSize=50")
      ),
      {
        page: 3,
        pageSize: 50,
      }
    );
  });

  it("accepts maximum pagination limits", () => {
    assert.deepEqual(
      parseFinancialPagination(
        params("page=10000&pageSize=100")
      ),
      {
        page: 10000,
        pageSize: 100,
      }
    );
  });

  for (const page of [
    "0",
    "-1",
    "10001",
    "1.5",
    "abc",
  ]) {
    it(`rejects invalid page ${page}`, () => {
      assert.throws(() =>
        parseFinancialPagination(
          params(`page=${page}`)
        )
      );
    });
  }

  for (const pageSize of [
    "0",
    "-1",
    "101",
    "2.5",
    "abc",
  ]) {
    it(`rejects invalid page size ${pageSize}`, () => {
      assert.throws(() =>
        parseFinancialPagination(
          params(`pageSize=${pageSize}`)
        )
      );
    });
  }

  it("rejects duplicate pagination parameters", () => {
    assert.throws(() =>
      parseFinancialPagination(
        params("page=1&page=2")
      )
    );
  });
});

describe("Financial activity filter validation", () => {
  it("returns default activity filters", () => {
    assert.deepEqual(
      parseFinancialActivityFilters(params()),
      {
        dateFrom: undefined,
        dateToExclusive: undefined,
        page: 1,
        pageSize: 20,
        type: undefined,
      }
    );
  });

  it("accepts a valid activity type", () => {
    const result = parseFinancialActivityFilters(
      params("type=PAYMENT_APPROVED")
    );

    assert.equal(result.type, "PAYMENT_APPROVED");
  });

  it("normalizes lowercase activity types", () => {
    const result = parseFinancialActivityFilters(
      params("type=payment_approved")
    );

    assert.equal(result.type, "PAYMENT_APPROVED");
  });

  it("combines date, type and pagination filters", () => {
    const result = parseFinancialActivityFilters(
      params(
        "type=DUES_ISSUED&dateFrom=2026-12-01&dateToExclusive=2027-01-01&page=2&pageSize=10"
      )
    );

    assert.deepEqual(result, {
      dateFrom: "2026-12-01",
      dateToExclusive: "2027-01-01",
      page: 2,
      pageSize: 10,
      type: "DUES_ISSUED",
    });
  });

  it("rejects unknown activity types", () => {
    assert.throws(() =>
      parseFinancialActivityFilters(
        params("type=UNKNOWN")
      )
    );
  });

  it("rejects duplicate activity types", () => {
    assert.throws(() =>
      parseFinancialActivityFilters(
        params(
          "type=DUES_ISSUED&type=PAYMENT_APPROVED"
        )
      )
    );
  });
});

describe("Optional apartment ID validation", () => {
  it("returns undefined when no apartment is selected", () => {
    assert.equal(
      parseOptionalApartmentId(params()),
      undefined
    );
  });

  it("accepts a valid apartment ID", () => {
    assert.equal(
      parseOptionalApartmentId(
        params("apartmentId=42")
      ),
      "42"
    );
  });

  it("preserves large IDs without precision loss", () => {
    assert.equal(
      parseOptionalApartmentId(
        params("apartmentId=9007199254740993")
      ),
      "9007199254740993"
    );
  });

  it("accepts the maximum unsigned BIGINT ID", () => {
    assert.equal(
      parseOptionalApartmentId(
        params("apartmentId=18446744073709551615")
      ),
      "18446744073709551615"
    );
  });

  for (const id of [
    "0",
    "-1",
    "1.5",
    "abc",
    "001",
    "18446744073709551616",
    "999999999999999999999",
  ]) {
    it(`rejects invalid apartment ID ${id}`, () => {
      assert.throws(() =>
        parseOptionalApartmentId(
          params(`apartmentId=${id}`)
        )
      );
    });
  }

  it("rejects duplicate apartment IDs", () => {
    assert.throws(() =>
      parseOptionalApartmentId(
        params("apartmentId=1&apartmentId=2")
      )
    );
  });
});