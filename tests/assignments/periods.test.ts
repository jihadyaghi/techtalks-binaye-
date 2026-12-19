
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  periodsOverlap,
} from "../../src/lib/assignments/validation";

describe("Assignment period overlap", () => {
  it("allows consecutive non-overlapping periods", () => {
    assert.equal(
      periodsOverlap(
        "2026-01-01",
        "2026-01-31",
        "2026-02-01",
        "2026-02-28"
      ),
      false
    );
  });

  it("detects a shared boundary day", () => {
    assert.equal(
      periodsOverlap(
        "2026-01-01",
        "2026-01-31",
        "2026-01-31",
        "2026-02-28"
      ),
      true
    );
  });

  it("detects partially overlapping periods", () => {
    assert.equal(
      periodsOverlap(
        "2026-01-01",
        "2026-03-31",
        "2026-03-01",
        "2026-05-31"
      ),
      true
    );
  });

  it("detects identical periods", () => {
    assert.equal(
      periodsOverlap(
        "2026-01-01",
        "2026-12-31",
        "2026-01-01",
        "2026-12-31"
      ),
      true
    );
  });

  it("detects a fully contained period", () => {
    assert.equal(
      periodsOverlap(
        "2026-01-01",
        "2026-12-31",
        "2026-03-01",
        "2026-05-31"
      ),
      true
    );
  });

  it("detects a period containing the first period", () => {
    assert.equal(
      periodsOverlap(
        "2026-03-01",
        "2026-05-31",
        "2026-01-01",
        "2026-12-31"
      ),
      true
    );
  });

  it("allows separated periods in reverse order", () => {
    assert.equal(
      periodsOverlap(
        "2026-06-01",
        "2026-06-30",
        "2026-01-01",
        "2026-01-31"
      ),
      false
    );
  });

  it("detects overlap with an open-ended assignment", () => {
    assert.equal(
      periodsOverlap(
        "2026-01-01",
        null,
        "2026-12-01",
        "2026-12-31"
      ),
      true
    );
  });

  it("detects overlap when the second period is open-ended", () => {
    assert.equal(
      periodsOverlap(
        "2026-01-01",
        "2026-12-31",
        "2026-06-01",
        null
      ),
      true
    );
  });

  it("detects two open-ended assignments", () => {
    assert.equal(
      periodsOverlap(
        "2026-01-01",
        null,
        "2027-01-01",
        null
      ),
      true
    );
  });

  it("allows a historical period before an open-ended assignment", () => {
    assert.equal(
      periodsOverlap(
        "2026-06-01",
        null,
        "2026-01-01",
        "2026-05-31"
      ),
      false
    );
  });

  it("allows an open-ended assignment after a completed period", () => {
    assert.equal(
      periodsOverlap(
        "2026-01-01",
        "2026-05-31",
        "2026-06-01",
        null
      ),
      false
    );
  });

  it("detects identical single-day assignments", () => {
    assert.equal(
      periodsOverlap(
        "2026-12-01",
        "2026-12-01",
        "2026-12-01",
        "2026-12-01"
      ),
      true
    );
  });

  it("allows single-day assignments on different days", () => {
    assert.equal(
      periodsOverlap(
        "2026-12-01",
        "2026-12-01",
        "2026-12-02",
        "2026-12-02"
      ),
      false
    );
  });

  it("detects a single-day assignment inside another period", () => {
    assert.equal(
      periodsOverlap(
        "2026-12-01",
        "2026-12-31",
        "2026-12-15",
        "2026-12-15"
      ),
      true
    );
  });

  it("handles periods across calendar years", () => {
    assert.equal(
      periodsOverlap(
        "2026-12-01",
        "2027-01-31",
        "2027-01-01",
        "2027-02-28"
      ),
      true
    );
  });

  it("allows consecutive periods across calendar years", () => {
    assert.equal(
      periodsOverlap(
        "2026-12-01",
        "2026-12-31",
        "2027-01-01",
        "2027-01-31"
      ),
      false
    );
  });

  it("handles leap-day boundaries", () => {
    assert.equal(
      periodsOverlap(
        "2028-02-01",
        "2028-02-29",
        "2028-03-01",
        "2028-03-31"
      ),
      false
    );
  });

  it("produces the same result regardless of argument order", () => {
    const periods: Array<[string, string | null]> = [
      ["2026-01-01", "2026-01-31"],
      ["2026-01-15", "2026-02-28"],
      ["2026-03-01", "2026-03-31"],
      ["2026-04-01", null],
      ["2026-12-01", "2026-12-01"],
    ];

    for (const a of periods) {
      for (const b of periods) {
        assert.equal(
          periodsOverlap(a[0], a[1], b[0], b[1]),
          periodsOverlap(b[0], b[1], a[0], a[1])
        );
      }
    }
  });
});
