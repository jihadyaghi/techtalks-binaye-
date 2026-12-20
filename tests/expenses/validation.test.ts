import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { parseAmountCents, parseApprovalInput, parseBillingMonth, parseDate, parseExpenseFields, parseId } from "@/lib/expenses/validation";

function code(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return (error as { code?: string }).code ?? "UNKNOWN";
  }
  return "ACCEPTED";
}

describe("expense amounts", () => {
  it("converts valid amounts to exact cents", () => {
    assert.equal(parseAmountCents("1"), "100");
    assert.equal(parseAmountCents("0.01"), "1");
    assert.equal(parseAmountCents(" 1250.5 "), "125050");
    assert.equal(parseAmountCents("92233720368547758.07"), "9223372036854775807");
  });

  it("refuses malformed amounts", () => {
    for (const value of ["12x34", "12,50", "1,000", "1e3", "1.234", ".5", "5.", "01", "+5", "--5", "", "abc", 12, null, undefined]) {
      assert.equal(code(() => parseAmountCents(value)), "INVALID_AMOUNT", String(value));
    }
  });

  it("refuses zero and negative normal expenses, and amounts above BIGINT", () => {
    for (const value of ["0", "0.00", "-1", "92233720368547758.08"]) assert.equal(code(() => parseAmountCents(value)), "INVALID_AMOUNT", value);
  });

  it("allows signed adjustments but never zero", () => {
    assert.equal(parseAmountCents("-25.00", true), "-2500");
    assert.equal(parseAmountCents("25", true), "2500");
    assert.equal(code(() => parseAmountCents("0", true)), "INVALID_AMOUNT");
    assert.equal(code(() => parseAmountCents("-0.00", true)), "INVALID_AMOUNT");
  });
});

describe("expense dates and ids", () => {
  it("accepts real calendar dates only", () => {
    assert.equal(parseDate("2028-02-29", "Expense date"), "2028-02-29");
    for (const value of ["2027-02-29", "2026-13-01", "2026-1-1", "", null]) assert.equal(code(() => parseDate(value, "Expense date")), "INVALID_DATE", String(value));
  });

  it("limits dates and months to the years the dashboard can report", () => {
    assert.equal(parseBillingMonth("2000-01"), "2000-01-01");
    assert.equal(parseBillingMonth("2099-12"), "2099-12-01");
    for (const value of ["0000-01", "1999-12", "2100-01", "2026-13", "2026-1"]) assert.equal(code(() => parseBillingMonth(value)), "INVALID_BILLING_MONTH", value);
    for (const value of ["0001-01-01", "1999-12-31", "2100-01-01"]) assert.equal(code(() => parseDate(value, "Expense date")), "INVALID_DATE", value);
  });

  it("refuses ids outside BIGINT UNSIGNED", () => {
    assert.equal(code(() => parseId("18446744073709551615")), "ACCEPTED");
    for (const value of ["0", "-1", "1 OR 1=1", "18446744073709551616", "999999999999999999999"]) assert.equal(code(() => parseId(value)), "INVALID_ID", value);
  });

  it("returns only the known fields", () => {
    const fields = parseExpenseFields({ title: " Pump ", categoryId: "3", amount: "10", expenseDate: "2026-12-01", billingMonth: "2026-12", status: "APPROVED", created_by: "9" });
    assert.deepEqual(fields, { title: "Pump", categoryId: "3", amountCents: "1000", expenseDate: "2026-12-01", billingMonth: "2026-12-01", description: null });
  });
});

describe("expense approval body", () => {
  it("trims the self-approval reason and treats an empty one as absent", () => {
    assert.deepEqual(parseApprovalInput({}), { selfApprovalReason: null });
    assert.deepEqual(parseApprovalInput({ selfApprovalReason: null }), { selfApprovalReason: null });
    assert.deepEqual(parseApprovalInput({ selfApprovalReason: "   " }), { selfApprovalReason: null });
    assert.deepEqual(parseApprovalInput({ selfApprovalReason: " Only admin " }), { selfApprovalReason: "Only admin" });
  });
  it("refuses other types and reasons above the limit", () => {
    for (const value of [5, true, {}, ["x"]]) assert.equal(code(() => parseApprovalInput({ selfApprovalReason: value })), "INVALID_SELF_APPROVAL_REASON");
    assert.equal(code(() => parseApprovalInput({ selfApprovalReason: "x".repeat(2001) })), "INVALID_SELF_APPROVAL_REASON");
  });
});
