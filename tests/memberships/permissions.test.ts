
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  membershipPermissionsFor,
} from "../../src/lib/memberships/policy";

const ALLOWED = {
  canViewMembers: true,
  canAddMembers: true,
  canUpdateRoles: true,
  canUpdateStatus: true,
};

const DENIED = {
  canViewMembers: false,
  canAddMembers: false,
  canUpdateRoles: false,
  canUpdateStatus: false,
};

describe("Membership management permissions", () => {
  it("grants full permissions to building administrators", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set(["BUILDING_ADMIN"])
      ),
      ALLOWED
    );
  });

  it("denies membership management to treasurers", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set(["TREASURER"])
      ),
      DENIED
    );
  });

  it("denies membership management to residents", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set(["RESIDENT"])
      ),
      DENIED
    );
  });

  it("denies users without building roles", () => {
    assert.deepEqual(
      membershipPermissionsFor(new Set<string>()),
      DENIED
    );
  });

  it("grants permissions to administrators who are also treasurers", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set(["BUILDING_ADMIN", "TREASURER"])
      ),
      ALLOWED
    );
  });

  it("grants permissions to administrators who are also residents", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set(["BUILDING_ADMIN", "RESIDENT"])
      ),
      ALLOWED
    );
  });

  it("grants permissions to users with all building roles", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set([
          "BUILDING_ADMIN",
          "TREASURER",
          "RESIDENT",
        ])
      ),
      ALLOWED
    );
  });

  it("denies combined treasurer and resident roles", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set(["TREASURER", "RESIDENT"])
      ),
      DENIED
    );
  });

  it("does not grant access from platform administrator role alone", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set(["PLATFORM_ADMIN"])
      ),
      DENIED
    );
  });

  it("does not grant access to unknown roles", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set(["ADMIN", "OWNER", "UNKNOWN"])
      ),
      DENIED
    );
  });

  it("requires an exact administrator role code", () => {
    assert.deepEqual(
      membershipPermissionsFor(
        new Set(["building_admin"])
      ),
      DENIED
    );
  });

  it("does not mutate the original role set", () => {
    const roles = new Set([
      "BUILDING_ADMIN",
      "RESIDENT",
    ]);

    const original = [...roles];

    membershipPermissionsFor(roles);

    assert.deepEqual([...roles], original);
  });

  it("returns independent permission objects", () => {
    const roles = new Set(["BUILDING_ADMIN"]);

    const first = membershipPermissionsFor(roles);
    first.canAddMembers = false;

    assert.deepEqual(
      membershipPermissionsFor(roles),
      ALLOWED
    );
  });
});
