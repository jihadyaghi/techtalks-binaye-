
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isValidDate,
  isPositiveId,
  validateNewAssignment,
  validateEndAssignment,
  validateCancelAssignment,
  type ValidationResult,
} from "../../src/lib/assignments/validation";

const VALID_ASSIGNMENT = {
  userId: "12",
  type: "OWNER",
  startDate: "2026-12-01",
  endDate: "2027-12-01",
  notes: "Test assignment",
};

function expectInvalid<T>(
  result: ValidationResult<T>,
  field: string
): void {
  assert.equal(result.ok, false);

  if (!result.ok) {
    assert.ok(result.errors[field]);
  }
}

describe("Assignment calendar date validation", () => {
  for (const value of [
    "2026-12-01",
    "2026-01-01",
    "2026-12-31",
    "2024-02-29",
    "2000-02-29",
    "2026-04-30",
  ]) {
    it(`accepts valid date ${value}`, () => {
      assert.equal(isValidDate(value), true);
    });
  }

  for (const value of [
    "2026-02-29",
    "2026-02-30",
    "2026-04-31",
    "2026-13-01",
    "2026-00-01",
    "2026-01-00",
    "2026-01-32",
    "1900-02-29",
    "2026-1-01",
    "2026-01-1",
    "01-12-2026",
    "2026/12/01",
    "2026-12-01T00:00:00Z",
    " 2026-12-01 ",
    "",
    null,
    undefined,
    20261201,
    {},
    [],
  ]) {
    it(`rejects invalid date ${JSON.stringify(value)}`, () => {
      assert.equal(isValidDate(value), false);
    });
  }
});

describe("Assignment ID validation", () => {
  for (const value of [
    "1",
    "12",
    "999",
    "9007199254740993",
    "18446744073709551615",
  ]) {
    it(`accepts valid ID ${value}`, () => {
      assert.equal(isPositiveId(value), true);
    });
  }

  for (const value of [
    "0",
    "-1",
    "01",
    "001",
    "1.5",
    "1e3",
    "abc",
    "",
    " 12 ",
    "+12",
    "18446744073709551616",
    "999999999999999999999",
  ]) {
    it(`rejects invalid ID ${value}`, () => {
      assert.equal(isPositiveId(value), false);
    });
  }
});

describe("New assignment validation", () => {
  it("accepts a valid owner assignment", () => {
    assert.deepEqual(
      validateNewAssignment(VALID_ASSIGNMENT),
      {
        ok: true,
        value: VALID_ASSIGNMENT,
      }
    );
  });

  it("accepts a valid tenant assignment", () => {
    const input = {
      ...VALID_ASSIGNMENT,
      type: "TENANT",
    };

    assert.deepEqual(
      validateNewAssignment(input),
      { ok: true, value: input }
    );
  });

  it("normalizes a numeric user ID", () => {
    const result = validateNewAssignment({
      ...VALID_ASSIGNMENT,
      userId: 12,
    });

    assert.ok(result.ok);
    assert.equal(result.value.userId, "12");
  });

  it("preserves large string IDs without precision loss", () => {
    const result = validateNewAssignment({
      ...VALID_ASSIGNMENT,
      userId: "18446744073709551615",
    });

    assert.ok(result.ok);
    assert.equal(
      result.value.userId,
      "18446744073709551615"
    );
  });

  for (const value of [
    "",
    "0",
    "-1",
    "abc",
    "001",
    "18446744073709551616",
    null,
    undefined,
    0,
    -1,
    1.5,
  ]) {
    it(`rejects invalid user ID ${String(value)}`, () => {
      expectInvalid(
        validateNewAssignment({
          ...VALID_ASSIGNMENT,
          userId: value,
        }),
        "userId"
      );
    });
  }

  for (const value of [
    "RESIDENT",
    "ADMIN",
    "owner",
    "tenant",
    "",
    null,
    undefined,
  ]) {
    it(`rejects invalid assignment type ${String(value)}`, () => {
      expectInvalid(
        validateNewAssignment({
          ...VALID_ASSIGNMENT,
          type: value,
        }),
        "type"
      );
    });
  }

  it("rejects a missing start date", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        startDate: undefined,
      }),
      "startDate"
    );
  });

  it("rejects an invalid start date", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        startDate: "2026-02-30",
      }),
      "startDate"
    );
  });

  it("rejects an invalid end date", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        endDate: "2027-02-30",
      }),
      "endDate"
    );
  });

  it("rejects an end date before the start date", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        endDate: "2026-11-30",
      }),
      "endDate"
    );
  });

  it("accepts a one-day assignment", () => {
    const result = validateNewAssignment({
      ...VALID_ASSIGNMENT,
      endDate: VALID_ASSIGNMENT.startDate,
    });

    assert.ok(result.ok);
    assert.equal(
      result.value.endDate,
      result.value.startDate
    );
  });

  for (const value of [null, undefined, ""]) {
    it(`accepts an open-ended assignment: ${String(value)}`, () => {
      const result = validateNewAssignment({
        ...VALID_ASSIGNMENT,
        endDate: value,
      });

      assert.ok(result.ok);
      assert.equal(result.value.endDate, null);
    });
  }

  it("returns multiple validation errors together", () => {
    const result = validateNewAssignment({});

    assert.equal(result.ok, false);

    if (!result.ok) {
      assert.ok(result.errors.userId);
      assert.ok(result.errors.type);
      assert.ok(result.errors.startDate);
    }
  });

  it("rejects a null request body", () => {
    expectInvalid(
      validateNewAssignment(null),
      "userId"
    );
  });

  it("does not mutate the original request", () => {
    const input = { ...VALID_ASSIGNMENT };
    const original = { ...input };

    validateNewAssignment(input);

    assert.deepEqual(input, original);
  });
});

describe("Assignment notes validation", () => {
  it("trims surrounding whitespace", () => {
    const result = validateNewAssignment({
      ...VALID_ASSIGNMENT,
      notes: "  Test notes  ",
    });

    assert.ok(result.ok);
    assert.equal(result.value.notes, "Test notes");
  });

  for (const value of [
    null,
    undefined,
    "",
    "   ",
  ]) {
    it(`normalizes empty notes ${String(value)} to null`, () => {
      const result = validateNewAssignment({
        ...VALID_ASSIGNMENT,
        notes: value,
      });

      assert.ok(result.ok);
      assert.equal(result.value.notes, null);
    });
  }

  it("accepts notes with exactly 500 characters", () => {
    const result = validateNewAssignment({
      ...VALID_ASSIGNMENT,
      notes: "a".repeat(500),
    });

    assert.ok(result.ok);
    assert.equal(result.value.notes?.length, 500);
  });

  it("rejects notes exceeding 500 characters", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        notes: "a".repeat(501),
      }),
      "notes"
    );
  });

  for (const value of [123, true, {}, []]) {
    it(`rejects non-text notes ${JSON.stringify(value)}`, () => {
      expectInvalid(
        validateNewAssignment({
          ...VALID_ASSIGNMENT,
          notes: value,
        }),
        "notes"
      );
    });
  }
});

describe("End assignment request validation", () => {
  it("accepts a valid end date", () => {
    assert.deepEqual(
      validateEndAssignment({
        endDate: "2026-12-31",
      }),
      {
        ok: true,
        value: { endDate: "2026-12-31" },
      }
    );
  });

  for (const value of [
    "",
    null,
    undefined,
    "2026-02-30",
    "2026-13-01",
    "31-12-2026",
    20261231,
    {},
    [],
  ]) {
    it(`rejects invalid end date ${JSON.stringify(value)}`, () => {
      expectInvalid(
        validateEndAssignment({
          endDate: value,
        }),
        "endDate"
      );
    });
  }

  it("rejects a null request body", () => {
    expectInvalid(
      validateEndAssignment(null),
      "endDate"
    );
  });

  it("rejects a missing end date", () => {
    expectInvalid(
      validateEndAssignment({}),
      "endDate"
    );
  });
});

describe("Cancel assignment request validation", () => {
  it("accepts a valid cancellation reason", () => {
    assert.deepEqual(
      validateCancelAssignment({
        reason: "Tenant changed plans.",
      }),
      {
        ok: true,
        value: {
          reason: "Tenant changed plans.",
        },
      }
    );
  });

  it("trims surrounding whitespace", () => {
    assert.deepEqual(
      validateCancelAssignment({
        reason: "  Incorrect assignment  ",
      }),
      {
        ok: true,
        value: {
          reason: "Incorrect assignment",
        },
      }
    );
  });

  it("accepts a one-character reason", () => {
    const result = validateCancelAssignment({
      reason: "A",
    });

    assert.ok(result.ok);
    assert.equal(result.value.reason, "A");
  });

  it("accepts exactly 500 characters", () => {
    const result = validateCancelAssignment({
      reason: "a".repeat(500),
    });

    assert.ok(result.ok);
    assert.equal(result.value.reason.length, 500);
  });

  it("rejects more than 500 characters", () => {
    expectInvalid(
      validateCancelAssignment({
        reason: "a".repeat(501),
      }),
      "reason"
    );
  });

  for (const value of [
    "",
    "   ",
    "\n\t",
    null,
    undefined,
    123,
    true,
    {},
    [],
  ]) {
    it(`rejects invalid reason ${JSON.stringify(value)}`, () => {
      expectInvalid(
        validateCancelAssignment({
          reason: value,
        }),
        "reason"
      );
    });
  }

  for (const value of [
    null,
    undefined,
    [],
    "invalid",
    123,
    true,
  ]) {
    it(`rejects invalid cancellation body ${JSON.stringify(value)}`, () => {
      expectInvalid(
        validateCancelAssignment(value),
        "reason"
      );
    });
  }

  it("rejects a missing cancellation reason", () => {
    expectInvalid(
      validateCancelAssignment({}),
      "reason"
    );
  });

  it("does not mutate the original request", () => {
    const input = {
      reason: "  Cancel assignment  ",
    };

    const original = { ...input };

    validateCancelAssignment(input);

    assert.deepEqual(input, original);
  });
});
