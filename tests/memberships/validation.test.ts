
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { HttpError } from "../../src/lib/http";

import {
  parseMemberEmail,
  parseMembershipRoles,
  parseMembershipStatus,
  parseAddMemberInput,
  parseUpdateMemberRolesInput,
  parseUpdateMemberStatusInput,
} from "../../src/lib/memberships/validation";

function expectValidationError(
  operation: () => unknown,
  field?: string
): void {
  assert.throws(operation, (error: unknown) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 400);
    assert.equal(error.code, "VALIDATION_ERROR");

    if (field) {
      assert.ok(error.fieldErrors?.[field]);
    }

    return true;
  });
}

describe("Membership email validation", () => {
  it("accepts a valid email address", () => {
    assert.equal(
      parseMemberEmail("resident@example.com"),
      "resident@example.com"
    );
  });

  it("normalizes uppercase email addresses", () => {
    assert.equal(
      parseMemberEmail("Resident@EXAMPLE.COM"),
      "resident@example.com"
    );
  });

  it("removes surrounding whitespace", () => {
    assert.equal(
      parseMemberEmail("  resident@example.com  "),
      "resident@example.com"
    );
  });

  it("accepts an email with a plus alias", () => {
    assert.equal(
      parseMemberEmail("resident+test@example.com"),
      "resident+test@example.com"
    );
  });

  for (const value of [
    "",
    "   ",
    "invalid",
    "resident@",
    "@example.com",
    "resident@example",
    "resident @example.com",
    "resident@@example.com",
    null,
    undefined,
    123,
    [],
    {},
  ]) {
    it(`rejects invalid email ${String(value)}`, () => {
      expectValidationError(
        () => parseMemberEmail(value),
        "email"
      );
    });
  }

  it("rejects emails exceeding 255 characters", () => {
    expectValidationError(
      () => parseMemberEmail(
        `${"a".repeat(256)}@example.com`
      ),
      "email"
    );
  });
});

describe("Membership role validation", () => {
  it("accepts the building administrator role", () => {
    assert.deepEqual(
      parseMembershipRoles(["BUILDING_ADMIN"]),
      ["BUILDING_ADMIN"]
    );
  });

  it("accepts the treasurer role", () => {
    assert.deepEqual(
      parseMembershipRoles(["TREASURER"]),
      ["TREASURER"]
    );
  });

  it("accepts the resident role", () => {
    assert.deepEqual(
      parseMembershipRoles(["RESIDENT"]),
      ["RESIDENT"]
    );
  });

  it("accepts multiple roles", () => {
    assert.deepEqual(
      parseMembershipRoles([
        "BUILDING_ADMIN",
        "TREASURER",
      ]),
      ["BUILDING_ADMIN", "TREASURER"]
    );
  });

  it("returns roles in canonical order", () => {
    assert.deepEqual(
      parseMembershipRoles([
        "RESIDENT",
        "TREASURER",
        "BUILDING_ADMIN",
      ]),
      ["BUILDING_ADMIN", "TREASURER", "RESIDENT"]
    );
  });

  it("does not mutate the original role array", () => {
    const input = ["RESIDENT", "BUILDING_ADMIN"];
    const original = [...input];

    parseMembershipRoles(input);

    assert.deepEqual(input, original);
  });

  it("rejects duplicate roles", () => {
    expectValidationError(
      () => parseMembershipRoles([
        "RESIDENT",
        "RESIDENT",
      ]),
      "roles"
    );
  });

  it("rejects more than three roles", () => {
    expectValidationError(
      () => parseMembershipRoles([
        "BUILDING_ADMIN",
        "TREASURER",
        "RESIDENT",
        "RESIDENT",
      ]),
      "roles"
    );
  });

  for (const value of [
    [],
    ["ADMIN"],
    ["PLATFORM_ADMIN"],
    ["OWNER"],
    ["TENANT"],
    ["resident"],
    [" RESIDENT "],
    ["RESIDENT", "INVALID"],
    [123],
    [null],
    "RESIDENT",
    null,
    undefined,
    {},
  ]) {
    it(`rejects invalid roles ${JSON.stringify(value)}`, () => {
      expectValidationError(
        () => parseMembershipRoles(value),
        "roles"
      );
    });
  }
});

describe("Membership status validation", () => {
  it("accepts ACTIVE", () => {
    assert.equal(
      parseMembershipStatus("ACTIVE"),
      "ACTIVE"
    );
  });

  it("accepts INACTIVE", () => {
    assert.equal(
      parseMembershipStatus("INACTIVE"),
      "INACTIVE"
    );
  });

  for (const value of [
    "",
    "active",
    "inactive",
    "PENDING",
    "DELETED",
    "SUSPENDED",
    " ACTIVE ",
    null,
    undefined,
    true,
    1,
    [],
    {},
  ]) {
    it(`rejects invalid status ${String(value)}`, () => {
      expectValidationError(
        () => parseMembershipStatus(value),
        "status"
      );
    });
  }
});

describe("Add member request validation", () => {
  it("accepts and normalizes a valid request", () => {
    assert.deepEqual(
      parseAddMemberInput({
        email: "  RESIDENT@EXAMPLE.COM  ",
        roles: ["RESIDENT", "TREASURER"],
      }),
      {
        email: "resident@example.com",
        roles: ["TREASURER", "RESIDENT"],
      }
    );
  });

  it("rejects a missing email", () => {
    expectValidationError(
      () => parseAddMemberInput({
        roles: ["RESIDENT"],
      }),
      "email"
    );
  });

  it("rejects missing roles", () => {
    expectValidationError(
      () => parseAddMemberInput({
        email: "resident@example.com",
      }),
      "roles"
    );
  });

  it("rejects client-supplied building IDs", () => {
    expectValidationError(
      () => parseAddMemberInput({
        email: "resident@example.com",
        roles: ["RESIDENT"],
        buildingId: "2",
      }),
      "buildingId"
    );
  });

  it("rejects client-supplied user IDs", () => {
    expectValidationError(
      () => parseAddMemberInput({
        email: "resident@example.com",
        roles: ["RESIDENT"],
        userId: "5",
      }),
      "userId"
    );
  });

  it("rejects platform administrator escalation", () => {
    expectValidationError(
      () => parseAddMemberInput({
        email: "resident@example.com",
        roles: ["RESIDENT"],
        isPlatformAdmin: true,
      }),
      "isPlatformAdmin"
    );
  });

  it("rejects client-supplied membership status", () => {
    expectValidationError(
      () => parseAddMemberInput({
        email: "resident@example.com",
        roles: ["RESIDENT"],
        status: "ACTIVE",
      }),
      "status"
    );
  });

  for (const value of [
    null,
    undefined,
    [],
    "invalid",
    123,
    true,
  ]) {
    it(`rejects invalid body ${String(value)}`, () => {
      expectValidationError(
        () => parseAddMemberInput(value)
      );
    });
  }
});

describe("Update member roles request validation", () => {
  it("accepts a valid role update", () => {
    assert.deepEqual(
      parseUpdateMemberRolesInput({
        roles: ["RESIDENT", "TREASURER"],
      }),
      {
        roles: ["TREASURER", "RESIDENT"],
      }
    );
  });

  it("rejects empty roles", () => {
    expectValidationError(
      () => parseUpdateMemberRolesInput({
        roles: [],
      }),
      "roles"
    );
  });

  it("rejects missing roles", () => {
    expectValidationError(
      () => parseUpdateMemberRolesInput({}),
      "roles"
    );
  });

  it("rejects unsupported roles", () => {
    expectValidationError(
      () => parseUpdateMemberRolesInput({
        roles: ["PLATFORM_ADMIN"],
      }),
      "roles"
    );
  });

  it("rejects changing the email through the roles endpoint", () => {
    expectValidationError(
      () => parseUpdateMemberRolesInput({
        roles: ["RESIDENT"],
        email: "other@example.com",
      }),
      "email"
    );
  });

  it("rejects changing status through the roles endpoint", () => {
    expectValidationError(
      () => parseUpdateMemberRolesInput({
        roles: ["RESIDENT"],
        status: "INACTIVE",
      }),
      "status"
    );
  });

  it("rejects a null request body", () => {
    expectValidationError(
      () => parseUpdateMemberRolesInput(null)
    );
  });
});

describe("Update membership status request validation", () => {
  it("accepts activation", () => {
    assert.deepEqual(
      parseUpdateMemberStatusInput({
        status: "ACTIVE",
      }),
      { status: "ACTIVE" }
    );
  });

  it("accepts deactivation", () => {
    assert.deepEqual(
      parseUpdateMemberStatusInput({
        status: "INACTIVE",
      }),
      { status: "INACTIVE" }
    );
  });

  it("rejects missing status", () => {
    expectValidationError(
      () => parseUpdateMemberStatusInput({}),
      "status"
    );
  });

  it("rejects unsupported status", () => {
    expectValidationError(
      () => parseUpdateMemberStatusInput({
        status: "DELETED",
      }),
      "status"
    );
  });

  it("rejects role changes through the status endpoint", () => {
    expectValidationError(
      () => parseUpdateMemberStatusInput({
        status: "ACTIVE",
        roles: ["BUILDING_ADMIN"],
      }),
      "roles"
    );
  });

  it("rejects a client-supplied membership ID", () => {
    expectValidationError(
      () => parseUpdateMemberStatusInput({
        status: "INACTIVE",
        membershipId: "99",
      }),
      "membershipId"
    );
  });

  it("rejects a null request body", () => {
    expectValidationError(
      () => parseUpdateMemberStatusInput(null)
    );
  });
});
