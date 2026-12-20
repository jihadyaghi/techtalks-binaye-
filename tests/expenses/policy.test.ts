import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { correctionExceedsExpense, expenseApprovalRule, expensePermissionsFor } from "@/lib/expenses/policy";

const none = { canView: false, canRecord: false, canReview: false, canManageCategories: false };

describe("expense permissions", () => {
  it("lets a treasurer record but not review", () => {
    assert.deepEqual(expensePermissionsFor(new Set(["TREASURER"])), { canView: true, canRecord: true, canReview: false, canManageCategories: false });
  });
  it("lets a building admin review and manage categories but not record", () => {
    assert.deepEqual(expensePermissionsFor(new Set(["BUILDING_ADMIN"])), { canView: true, canRecord: false, canReview: true, canManageCategories: true });
  });
  it("gives a member with both roles the capabilities of both, in any order", () => {
    const all = { canView: true, canRecord: true, canReview: true, canManageCategories: true };
    assert.deepEqual(expensePermissionsFor(new Set(["BUILDING_ADMIN", "TREASURER"])), all);
    assert.deepEqual(expensePermissionsFor(new Set(["RESIDENT", "TREASURER", "BUILDING_ADMIN"])), all);
  });
  it("adds nothing for the resident role", () => {
    assert.deepEqual(expensePermissionsFor(new Set(["RESIDENT"])), none);
    assert.deepEqual(expensePermissionsFor(new Set(["RESIDENT", "TREASURER"])), expensePermissionsFor(new Set(["TREASURER"])));
  });
  it("denies members without a known role", () => {
    assert.deepEqual(expensePermissionsFor(new Set()), none);
    assert.deepEqual(expensePermissionsFor(new Set(["PLATFORM_ADMIN"])), none);
  });
});

describe("expense self-approval rule", () => {
  const involved = (...ids: string[]) => new Set(ids);
  it("allows an administrator who neither recorded nor edited the entry", () => {
    assert.equal(expenseApprovalRule("2", involved("1"), ["1", "2"]), "ALLOWED");
    assert.equal(expenseApprovalRule("2", involved("1"), ["2"]), "ALLOWED");
  });
  it("refuses the recorder or an editor while an independent administrator exists", () => {
    assert.equal(expenseApprovalRule("1", involved("1"), ["1", "2"]), "OTHER_ADMIN_REQUIRED");
    assert.equal(expenseApprovalRule("2", involved("1", "2"), ["1", "2", "3"]), "OTHER_ADMIN_REQUIRED");
  });
  it("asks for a reason when nobody independent is left, so an entry can never be stuck", () => {
    assert.equal(expenseApprovalRule("1", involved("1"), ["1"]), "REASON_REQUIRED");
    for (const approver of ["1", "2"]) assert.equal(expenseApprovalRule(approver, involved("1", "2"), ["1", "2"]), "REASON_REQUIRED");
  });
});

describe("expense correction limit", () => {
  const exceeds = (net: string, correction: string) => correctionExceedsExpense(BigInt(net), BigInt(correction));
  it("accepts corrections down to exactly zero and refuses one cent more", () => {
    assert.equal(exceeds("10000", "-9999"), false);
    assert.equal(exceeds("10000", "-10000"), false);
    assert.equal(exceeds("10000", "-10001"), true);
    assert.equal(exceeds("0", "-1"), true);
    assert.equal(exceeds("9223372036854775807", "-9223372036854775807"), false);
  });
  it("never refuses a positive correction, also on an older expense below zero", () => {
    assert.equal(exceeds("0", "1"), false);
    assert.equal(exceeds("-5000", "2000"), false);
    assert.equal(exceeds("-5000", "-1"), true);
  });
});
