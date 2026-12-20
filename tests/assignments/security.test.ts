
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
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
  notes: "Security test",
};

function expectInvalid<T>(
  result: ValidationResult<T>,
  field: string
): void {
  assert.equal(result.ok, false);

  if (!result.ok) {
    assert.ok(
      Object.hasOwn(result.errors, field)
    );

    assert.equal(
      typeof result.errors[field],
      "string"
    );
  }
}

describe("Assignment numeric ID security", () => {
  it("accepts the maximum safe numeric ID", () => {
    const result = validateNewAssignment({
      ...VALID_ASSIGNMENT,
      userId: Number.MAX_SAFE_INTEGER,
    });

    assert.ok(result.ok);

    assert.equal(
      result.value.userId,
      String(Number.MAX_SAFE_INTEGER)
    );
  });

  it("rejects unsafe numeric IDs", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        userId: Number.MAX_SAFE_INTEGER + 1,
      }),
      "userId"
    );
  });

  it("rejects extremely large numeric IDs", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        userId: 1e19,
      }),
      "userId"
    );
  });

  it("rejects NaN", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        userId: NaN,
      }),
      "userId"
    );
  });

  it("rejects Infinity", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        userId: Infinity,
      }),
      "userId"
    );
  });

  it("rejects negative Infinity", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        userId: -Infinity,
      }),
      "userId"
    );
  });

  it("preserves large IDs supplied as strings", () => {
    const result = validateNewAssignment({
      ...VALID_ASSIGNMENT,
      userId: "9007199254740993",
    });

    assert.ok(result.ok);

    assert.equal(
      result.value.userId,
      "9007199254740993"
    );
  });

  it("preserves the maximum unsigned BIGINT ID", () => {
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
});

describe("Assignment request body security", () => {
  const invalidBodies = [
    null,
    undefined,
    [],
    [VALID_ASSIGNMENT],
    "invalid",
    123,
    true,
  ];

  for (const [index, body] of invalidBodies.entries()) {
    it(`rejects invalid creation body ${index + 1}`, () => {
      expectInvalid(
        validateNewAssignment(body),
        "userId"
      );
    });

    it(`rejects invalid ending body ${index + 1}`, () => {
      expectInvalid(
        validateEndAssignment(body),
        "endDate"
      );
    });

    it(`rejects invalid cancellation body ${index + 1}`, () => {
      expectInvalid(
        validateCancelAssignment(body),
        "reason"
      );
    });
  }
});

describe("Assignment creation field protection", () => {
  const forbiddenFields = {
    id: "99",
    assignmentId: "99",
    buildingId: "2",
    apartmentId: "20",
    createdBy: "1",
    endedBy: "1",
    cancelledBy: "1",
    cancelledAt: "2026-12-01",
    cancellationReason: "Unauthorized",
    status: "CURRENT",
    role: "BUILDING_ADMIN",
    isPlatformAdmin: true,
  };

  for (const [field, value] of Object.entries(
    forbiddenFields
  )) {
    it(`rejects client-supplied ${field}`, () => {
      expectInvalid(
        validateNewAssignment({
          ...VALID_ASSIGNMENT,
          [field]: value,
        }),
        field
      );
    });
  }

  it("rejects a JSON __proto__ field", () => {
    const body = JSON.parse(
      JSON.stringify(VALID_ASSIGNMENT).slice(0, -1) +
        ',"__proto__":{"isAdmin":true}}'
    );

    expectInvalid(
      validateNewAssignment(body),
      "__proto__"
    );
  });

  it("rejects a constructor field", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        constructor: "invalid",
      }),
      "constructor"
    );
  });

  it("rejects a prototype field", () => {
    expectInvalid(
      validateNewAssignment({
        ...VALID_ASSIGNMENT,
        prototype: {},
      }),
      "prototype"
    );
  });
});

describe("End assignment field protection", () => {
  const forbiddenFields = {
    assignmentId: "99",
    apartmentId: "20",
    buildingId: "2",
    userId: "5",
    startDate: "2026-01-01",
    type: "OWNER",
    status: "PAST",
    endedBy: "1",
    endedAt: "2026-12-01",
  };

  for (const [field, value] of Object.entries(
    forbiddenFields
  )) {
    it(`rejects client-supplied ${field}`, () => {
      expectInvalid(
        validateEndAssignment({
          endDate: "2026-12-31",
          [field]: value,
        }),
        field
      );
    });
  }

  it("rejects a JSON __proto__ field", () => {
    const body = JSON.parse(
      '{"endDate":"2026-12-31","__proto__":{}}'
    );

    expectInvalid(
      validateEndAssignment(body),
      "__proto__"
    );
  });
});

describe("Cancel assignment field protection", () => {
  const forbiddenFields = {
    assignmentId: "99",
    apartmentId: "20",
    buildingId: "2",
    userId: "5",
    cancelledBy: "1",
    cancelledAt: "2026-12-01",
    status: "CANCELLED",
    endDate: "2026-12-31",
    role: "BUILDING_ADMIN",
  };

  for (const [field, value] of Object.entries(
    forbiddenFields
  )) {
    it(`rejects client-supplied ${field}`, () => {
      expectInvalid(
        validateCancelAssignment({
          reason: "Incorrect assignment",
          [field]: value,
        }),
        field
      );
    });
  }

  it("rejects a JSON __proto__ field", () => {
    const body = JSON.parse(
      '{"reason":"Cancel assignment","__proto__":{}}'
    );

    expectInvalid(
      validateCancelAssignment(body),
      "__proto__"
    );
  });
});

describe("Assignment validation error integrity", () => {
  it("reports multiple unsupported fields", () => {
    const result = validateNewAssignment({
      ...VALID_ASSIGNMENT,
      buildingId: "2",
      createdBy: "1",
      status: "CURRENT",
    });

    assert.equal(result.ok, false);

    if (!result.ok) {
      assert.ok(result.errors.buildingId);
      assert.ok(result.errors.createdBy);
      assert.ok(result.errors.status);
    }
  });

  it("reports invalid data and unsupported fields together", () => {
    const result = validateNewAssignment({
      ...VALID_ASSIGNMENT,
      userId: "0",
      buildingId: "2",
    });

    assert.equal(result.ok, false);

    if (!result.ok) {
      assert.ok(result.errors.userId);
      assert.ok(result.errors.buildingId);
    }
  });

  it("does not modify rejected request objects", () => {
    const input = {
      ...VALID_ASSIGNMENT,
      buildingId: "2",
    };

    const original = { ...input };

    validateNewAssignment(input);

    assert.deepEqual(input, original);
  });
});
