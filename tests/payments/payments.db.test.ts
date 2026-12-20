// Database integration tests for Payment Management (BIN-18): real MySQL, real migrations 001–008,
// and the real service layer (the same code the API routes call). Skipped unless TEST_DB_HOST is set.
// Run: see docs/BIN-18-payment-management.md → "Running the tests".
import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { adminConnection, createTestDatabase, ids, resetPayments, testDb } from "../support/payments-db.ts";

type Service = typeof import("@/lib/payments/service");
type BalanceService = typeof import("@/lib/payments/balance-service");

let svc: Service;
let balances: BalanceService;
let closePool: () => Promise<void>;

const B = ids.building;
const DATE = "2026-12-01";

async function expectError(promise: Promise<unknown>, status: number, code: string) {
  await assert.rejects(promise, (error: { status?: number; code?: string; message?: string }) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    assert.equal(error.status, status);
    return true;
  });
}

function record(userId: string, body: Record<string, unknown>, buildingId = B) {
  return svc.recordPayment(buildingId, userId, { paymentDate: DATE, paymentMethod: "CASH", allocationMode: "FIFO", idempotencyKey: randomUUID(), ...body });
}

async function recordAndApprove(apartmentId: string, amountCents: string, extra: Record<string, unknown> = {}) {
  const { payment } = await record(ids.treasurer, { apartmentId, amountCents, ...extra });
  return svc.approvePayment(B, payment.id, ids.adminB, { confirm: true });
}

async function balanceOf(apartmentId: string, buildingId = B, userId = ids.adminB) {
  const summary = await svc.getOutstandingDues(buildingId, apartmentId, userId);
  return summary;
}

async function sql<T = unknown>(query: string, params: unknown[] = []): Promise<T> {
  const db = await adminConnection();
  try {
    const [rows] = await db.query(query, params);
    return rows as T;
  } finally {
    await db.end();
  }
}

describe("Payment Management — database integration", { skip: !testDb.enabled && "set TEST_DB_HOST to run" }, () => {
  before(async () => {
    await createTestDatabase();
    process.env.DB_HOST = testDb.host;
    process.env.DB_PORT = String(testDb.port);
    process.env.DB_USER = testDb.user;
    process.env.DB_PASSWORD = testDb.password;
    process.env.DB_NAME = testDb.name;
    svc = await import("@/lib/payments/service");
    balances = await import("@/lib/payments/balance-service");
    const pool = (await import("@/lib/db")).default;
    closePool = () => pool.end();
  });

  after(async () => {
    await closePool?.();
  });

  beforeEach(() => resetPayments());

  describe("migration 008", () => {
    it("created the tables, generated reversal keys and triggers", async () => {
      const triggers = await sql<{ TRIGGER_NAME: string }[]>("SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ? ORDER BY 1", [testDb.name]);
      assert.equal(triggers.length, 6);
      const keys = await sql<{ INDEX_NAME: string }[]>("SELECT DISTINCT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'payments'", [testDb.name]);
      const names = keys.map((k) => k.INDEX_NAME);
      for (const key of ["uq_payment_approved_reversal", "uq_payment_open_reversal", "uq_payment_idempotency", "uq_payment_apartment_building"]) assert.ok(names.includes(key), key);
    });
  });

  describe("recording payments", () => {
    it("PAY-T01 records a valid cash payment as PENDING with FIFO allocations", async () => {
      const { payment, replayed } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "12000", notes: "Cash at the door" });
      assert.equal(replayed, false);
      assert.equal(payment.status, "PENDING");
      assert.equal(payment.paymentMethod, "CASH");
      assert.equal(payment.entryType, "PAYMENT");
      assert.deepEqual(payment.allocations.map((a) => [a.apartmentDueId, a.amountCents]), [[ids.oct101, "5000"], [ids.nov101, "7000"]]);
      const audit = await sql<{ action: string }[]>("SELECT action FROM audit_logs WHERE entity_id = ?", [payment.id]);
      assert.deepEqual(audit.map((a) => a.action), ["PAYMENT_RECORDED"]);
    });

    it("PAY-T02/T03 rejects zero and negative amounts", async () => {
      await expectError(record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "0" }), 422, "VALIDATION_ERROR");
      await expectError(record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "-500" }), 422, "VALIDATION_ERROR");
    });

    it("PAY-T04 full payment settles the apartment (PAID)", async () => {
      const approved = await recordAndApprove(ids.apt101, "30000");
      assert.deepEqual(approved.allocations.map((a) => a.amountCents), ["5000", "10000", "15000"]);
      const summary = await balanceOf(ids.apt101);
      assert.equal(summary.balanceCents, "0");
      assert.equal(summary.settlementStatus, "PAID");
    });

    it("PAY-T05/T06 partial and multiple partial payments leave the correct remaining balance", async () => {
      await recordAndApprove(ids.apt101, "4000");
      let summary = await balanceOf(ids.apt101);
      assert.equal(summary.balanceCents, "26000");
      assert.equal(summary.settlementStatus, "PARTIALLY_PAID");
      await recordAndApprove(ids.apt101, "3000");
      summary = await balanceOf(ids.apt101);
      assert.equal(summary.balanceCents, "23000");
      const oct = summary.dues.find((d) => d.apartmentDueId === ids.oct101)!;
      const nov = summary.dues.find((d) => d.apartmentDueId === ids.nov101)!;
      assert.equal(oct.remainingCents, "0", "PAY-06: two payments settled October");
      assert.equal(nov.remainingCents, "8000");
    });

    it("PAY-T07/T08 one payment covers several dues, oldest first", async () => {
      const preview = await svc.previewPayment(B, ids.treasurer, { apartmentId: ids.apt101, amountCents: "12000", paymentDate: DATE });
      assert.deepEqual(preview.allocations.map((a) => [a.billingMonth, a.amountCents, a.remainingAfterCents]), [["2026-10-01", "5000", "0"], ["2026-11-01", "7000", "3000"]]);
      assert.equal(preview.projectedBalanceCents, "18000");
    });

    it("PAY-T09 accepts a valid manual allocation", async () => {
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "12000", allocationMode: "MANUAL", allocations: [{ apartmentDueId: ids.dec101, amountCents: "10000" }, { apartmentDueId: ids.nov101, amountCents: "2000" }] });
      assert.deepEqual(payment.allocations.map((a) => [a.apartmentDueId, a.amountCents]), [[ids.nov101, "2000"], [ids.dec101, "10000"]]);
    });

    it("PAY-T10/T11 rejects mismatched totals and allocations above the remaining amount", async () => {
      await expectError(record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "12000", allocationMode: "MANUAL", allocations: [{ apartmentDueId: ids.nov101, amountCents: "2000" }] }), 422, "ALLOCATION_TOTAL_MISMATCH");
      await expectError(record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "6000", allocationMode: "MANUAL", allocations: [{ apartmentDueId: ids.oct101, amountCents: "6000" }] }), 422, "ALLOCATION_EXCEEDS_REMAINING");
    });

    it("PAY-T12 rejects allocation to a draft due (service and database trigger)", async () => {
      await expectError(record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "1000", allocationMode: "MANUAL", allocations: [{ apartmentDueId: ids.janDraft101, amountCents: "1000" }] }), 422, "DUE_NOT_ELIGIBLE");
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "1000" });
      await assert.rejects(sql("INSERT INTO payment_allocations (building_id, apartment_id, payment_id, apartment_due_id, amount_cents) VALUES (1, 11, ?, 104, 1)", [payment.id]), /ALLOCATION_DUE_NOT_ISSUED/);
    });

    it("PAY-T13 rejects cash allocated to a negative due (service and database trigger)", async () => {
      await expectError(record(ids.treasurer, { apartmentId: ids.apt102, amountCents: "1000", allocationMode: "MANUAL", allocations: [{ apartmentDueId: ids.credit102, amountCents: "1000" }] }), 422, "DUE_NOT_POSITIVE");
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt102, amountCents: "1000" });
      await assert.rejects(sql("INSERT INTO payment_allocations (building_id, apartment_id, payment_id, apartment_due_id, amount_cents) VALUES (1, 12, ?, 112, 1)", [payment.id]), /ALLOCATION_DUE_NOT_POSITIVE/);
    });

    it("PAY-T34 the same idempotency key never creates a second payment", async () => {
      const key = randomUUID();
      const body = { apartmentId: ids.apt101, amountCents: "2500", idempotencyKey: key };
      const [first, second] = await Promise.all([record(ids.treasurer, body), record(ids.treasurer, body)]);
      assert.equal(first.payment.id, second.payment.id);
      assert.equal([first.replayed, second.replayed].filter(Boolean).length, 1);
      const third = await record(ids.treasurer, body);
      assert.equal(third.replayed, true);
      const rows = await sql<{ n: number }[]>("SELECT COUNT(*) AS n FROM payments");
      assert.equal(Number(rows[0].n), 1);
      await expectError(record(ids.treasurer, { ...body, amountCents: "2600" }), 409, "IDEMPOTENCY_KEY_REUSED");
    });

    it("PAY-T35 credits reduce what may be paid, consistently with the balance service", async () => {
      let summary = await balanceOf(ids.apt102);
      assert.equal(summary.totalIssuedCents, "7000");
      assert.equal(summary.payableCents, "7000");
      await expectError(record(ids.treasurer, { apartmentId: ids.apt102, amountCents: "7500" }), 422, "EXCESS_PAYMENT");
      await recordAndApprove(ids.apt102, "7000");
      summary = await balanceOf(ids.apt102);
      assert.equal(summary.balanceCents, "0");
      assert.equal(summary.settlementStatus, "PAID");
      const dashboard = await withConn((c) => balances.listBuildingApartmentBalances(c, B));
      assert.deepEqual(dashboard.find((r) => r.apartmentId === ids.apt102), { apartmentId: ids.apt102, apartmentNumber: "102", totalIssuedCents: "7000", totalConfirmedPaidCents: "7000", balanceCents: "0", settlementStatus: "PAID" });
    });
  });

  describe("approval and rejection", () => {
    it("PAY-T14/T15 pending payments don't change the confirmed balance; approval does", async () => {
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "4000" });
      let summary = await balanceOf(ids.apt101);
      assert.equal(summary.balanceCents, "30000");
      assert.equal(summary.pendingPaymentsCents, "4000");
      const approved = await svc.approvePayment(B, payment.id, ids.adminB, { confirm: true });
      assert.equal(approved.status, "APPROVED");
      assert.equal(approved.reviewedByName, "Admin B");
      summary = await balanceOf(ids.apt101);
      assert.equal(summary.balanceCents, "26000");
      assert.equal(summary.pendingPaymentsCents, "0");
    });

    it("requires explicit confirmation", async () => {
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "100" });
      await expectError(svc.approvePayment(B, payment.id, ids.adminB, {}), 422, "VALIDATION_ERROR");
    });

    it("PAY-T16 treasurers and residents can't approve; residents can't view", async () => {
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "1000" });
      await expectError(svc.approvePayment(B, payment.id, ids.treasurer, { confirm: true }), 403, "FORBIDDEN");
      await expectError(svc.approvePayment(B, payment.id, ids.resident, { confirm: true }), 403, "FORBIDDEN");
      await expectError(svc.listPayments(B, ids.resident, new URLSearchParams()), 403, "FORBIDDEN");
      await expectError(record(ids.adminB, { apartmentId: ids.apt101, amountCents: "1000" }), 403, "FORBIDDEN");
    });

    it("PAY-T17/T18 rejection needs a reason and leaves the balance unchanged", async () => {
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "1000" });
      await expectError(svc.rejectPayment(B, payment.id, ids.adminB, { reason: "" }), 422, "VALIDATION_ERROR");
      const rejected = await svc.rejectPayment(B, payment.id, ids.adminB, { reason: "Cash was not received" });
      assert.equal(rejected.status, "REJECTED");
      assert.equal(rejected.rejectionReason, "Cash was not received");
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "30000");
      await expectError(svc.approvePayment(B, payment.id, ids.adminB, { confirm: true }), 409, "PAYMENT_NOT_PENDING");
    });

    it("PAY-T21 approving the same payment twice has a single financial effect", async () => {
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "5000" });
      const results = await Promise.allSettled([
        svc.approvePayment(B, payment.id, ids.adminB, { confirm: true }),
        svc.approvePayment(B, payment.id, ids.adminB, { confirm: true }),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      const failure = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
      assert.equal(failure.reason.code, "PAYMENT_NOT_PENDING");
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "25000");
    });

    it("PAY-T22 competing concurrent approvals never over-allocate a due", async () => {
      // Both pending payments target October ($50) in full; only one can be approved.
      const one = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "5000" });
      const two = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "5000", allocationMode: "MANUAL", allocations: [{ apartmentDueId: ids.oct101, amountCents: "5000" }] });
      const results = await Promise.allSettled([
        svc.approvePayment(B, one.payment.id, ids.adminB, { confirm: true }),
        svc.approvePayment(B, two.payment.id, ids.adminA, { confirm: true }),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      const failure = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
      assert.equal(failure.reason.status, 409);
      assert.equal(failure.reason.code, "OUTSTANDING_CHANGED");
      const rows = await sql<{ total: string }[]>(
        "SELECT CAST(SUM(pa.amount_cents) AS CHAR) AS total FROM payment_allocations pa JOIN payments p ON p.id = pa.payment_id WHERE p.status = 'APPROVED' AND pa.apartment_due_id = ?",
        [ids.oct101],
      );
      assert.equal(rows[0].total, "5000");
    });

    it("PAY-T22 competing approvals respect the apartment credit cap", async () => {
      const one = await record(ids.treasurer, { apartmentId: ids.apt102, amountCents: "5000" });
      const two = await record(ids.treasurer, { apartmentId: ids.apt102, amountCents: "5000" });
      const results = await Promise.allSettled([
        svc.approvePayment(B, one.payment.id, ids.adminB, { confirm: true }),
        svc.approvePayment(B, two.payment.id, ids.adminB, { confirm: true }),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal((await balanceOf(ids.apt102)).balanceCents, "2000");
    });

    it("PAY-T30 a database failure during approval rolls everything back", async () => {
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "5000" });
      await sql("RENAME TABLE audit_logs TO audit_logs_offline");
      try {
        await assert.rejects(svc.approvePayment(B, payment.id, ids.adminB, { confirm: true }));
      } finally {
        await sql("RENAME TABLE audit_logs_offline TO audit_logs");
      }
      const detail = await svc.getPaymentDetail(B, payment.id, ids.adminB);
      assert.equal(detail.status, "PENDING");
      assert.equal(detail.reviewedByName, null);
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "30000");
    });

    it("PAY-T31 the recorder can't self-approve while another admin exists", async () => {
      const { payment } = await record(ids.adminA, { apartmentId: ids.apt101, amountCents: "1000" });
      const detail = await svc.getPaymentDetail(B, payment.id, ids.adminA);
      assert.equal(detail.actions.approve, false);
      assert.equal(detail.selfApproval.otherApproverAvailable, true);
      await expectError(svc.approvePayment(B, payment.id, ids.adminA, { confirm: true, selfApprovalReason: "I am sure" }), 403, "SELF_APPROVAL_NOT_ALLOWED");
      const approved = await svc.approvePayment(B, payment.id, ids.adminB, { confirm: true });
      assert.equal(approved.status, "APPROVED");
    });

    it("PAY-T32/T33 permitted self-approval needs a reason and is audited", async () => {
      const S = ids.soloBuilding;
      const { payment } = await record(ids.solo, { apartmentId: ids.apt301, amountCents: "4000" }, S);
      await expectError(svc.approvePayment(S, payment.id, ids.solo, { confirm: true }), 422, "SELF_APPROVAL_REASON_REQUIRED");
      const approved = await svc.approvePayment(S, payment.id, ids.solo, { confirm: true, selfApprovalReason: "Only administrator of this building" });
      assert.equal(approved.status, "APPROVED");
      assert.equal(approved.approvalReason, "Only administrator of this building");
      const audit = await sql<{ metadata: string | { selfApproval: boolean; selfApprovalReason: string } }[]>("SELECT metadata FROM audit_logs WHERE entity_id = ? AND action = 'PAYMENT_APPROVED'", [payment.id]);
      const meta = typeof audit[0].metadata === "string" ? JSON.parse(audit[0].metadata) : audit[0].metadata;
      assert.equal(meta.selfApproval, true);
      assert.equal(meta.selfApprovalReason, "Only administrator of this building");
      assert.equal((await balanceOf(ids.apt301, S, ids.solo)).balanceCents, "6000");
    });
  });

  describe("building and apartment isolation", () => {
    it("PAY-T19 users of another building can't see or act on payments", async () => {
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "1000" });
      await expectError(svc.listPayments(B, ids.outsider, new URLSearchParams()), 403, "FORBIDDEN");
      await expectError(svc.getPaymentDetail(B, payment.id, ids.outsider), 403, "FORBIDDEN");
      await expectError(svc.approvePayment(B, payment.id, ids.outsider, { confirm: true }), 403, "FORBIDDEN");
      // Using their own building id with a payment of building 1:
      await expectError(svc.getPaymentDetail(ids.otherBuilding, payment.id, ids.outsider), 404, "NOT_FOUND");
      await expectError(svc.approvePayment(ids.otherBuilding, payment.id, ids.outsider, { confirm: true }), 404, "NOT_FOUND");
      await expectError(svc.getOutstandingDues(ids.otherBuilding, ids.apt101, ids.outsider), 404, "NOT_FOUND");
    });

    it("PAY-T20 can't allocate to another apartment's due or record for another building's apartment", async () => {
      await expectError(record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "1000", allocationMode: "MANUAL", allocations: [{ apartmentDueId: ids.oct102, amountCents: "1000" }] }), 422, "DUE_NOT_ELIGIBLE");
      await expectError(record(ids.treasurer, { apartmentId: ids.apt201, amountCents: "1000" }), 422, "APARTMENT_NOT_FOUND");
      await expectError(record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "1000", allocationMode: "MANUAL", allocations: [{ apartmentDueId: ids.oct201, amountCents: "1000" }] }), 422, "DUE_NOT_ELIGIBLE");
      // Database level: composite foreign key refuses a cross-apartment allocation.
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "1000" });
      await assert.rejects(sql("INSERT INTO payment_allocations (building_id, apartment_id, payment_id, apartment_due_id, amount_cents) VALUES (1, 11, ?, 111, 1)", [payment.id]), /foreign key constraint/i);
    });
  });

  describe("linked reversals", () => {
    it("PAY-T23/T24 creates a pending reversal and approval restores the original effect (spec §8.9)", async () => {
      // Owes $300. Wrong $80 approved, reversed, correct $50 approved -> $250 outstanding.
      const wrong = await recordAndApprove(ids.apt101, "8000");
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "22000");
      const reversal = await svc.requestReversal(B, wrong.id, ids.treasurer, { reason: "Recorded $80 but $50 was received" });
      assert.equal(reversal.payment.status, "PENDING");
      assert.equal(reversal.payment.entryType, "REVERSAL");
      assert.equal(reversal.payment.originalPaymentId, wrong.id);
      assert.equal(reversal.payment.amountCents, "8000");
      assert.deepEqual(reversal.payment.allocations.map((a) => [a.apartmentDueId, a.amountCents]), wrong.allocations.map((a) => [a.apartmentDueId, a.amountCents]));
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "22000", "pending reversal has no effect");

      const approvedReversal = await svc.approvePayment(B, reversal.payment.id, ids.adminB, { confirm: true });
      assert.equal(approvedReversal.status, "APPROVED");
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "30000");

      await recordAndApprove(ids.apt101, "5000");
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "25000");

      const original = await svc.getPaymentDetail(B, wrong.id, ids.adminB);
      assert.equal(original.status, "APPROVED", "original stays approved and visible");
      assert.equal(original.reversals.length, 1);
      assert.equal(original.actions.reverse, false);
      const ledger = await withConn((c) => balances.listPaymentLedger(c, B, { apartmentId: ids.apt101 }));
      assert.deepEqual(ledger.map((e) => e.entryType).sort(), ["PAYMENT", "PAYMENT", "REVERSAL"]);
      const actions = await sql<{ action: string }[]>("SELECT action FROM audit_logs WHERE entity_id = ? ORDER BY id", [reversal.payment.id]);
      assert.deepEqual(actions.map((a) => a.action), ["PAYMENT_REVERSAL_REQUESTED", "PAYMENT_REVERSAL_APPROVED"]);
    });

    it("PAY-T25 an original payment can be reversed only once (service and database)", async () => {
      const payment = await recordAndApprove(ids.apt101, "3000");
      const first = await svc.requestReversal(B, payment.id, ids.treasurer, { reason: "Duplicate entry" });
      await expectError(svc.requestReversal(B, payment.id, ids.treasurer, { reason: "Again" }), 409, "REVERSAL_EXISTS");
      await svc.approvePayment(B, first.payment.id, ids.adminB, { confirm: true });
      await expectError(svc.requestReversal(B, payment.id, ids.treasurer, { reason: "Third time" }), 409, "REVERSAL_EXISTS");
      await assert.rejects(
        sql("INSERT INTO payments (building_id, apartment_id, amount_cents, payment_date, entry_type, original_payment_id, correction_reason, created_by) VALUES (1, 11, 3000, '2026-12-01', 'REVERSAL', ?, 'direct', 3)", [payment.id]),
        /uq_payment_open_reversal/,
      );
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "30000");
    });

    it("a rejected reversal frees the payment for a new reversal request", async () => {
      const payment = await recordAndApprove(ids.apt101, "3000");
      const first = await svc.requestReversal(B, payment.id, ids.treasurer, { reason: "Mistake?" });
      await svc.rejectPayment(B, first.payment.id, ids.adminB, { reason: "The payment was correct" });
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "27000");
      const second = await svc.requestReversal(B, payment.id, ids.treasurer, { reason: "Confirmed mistake" });
      assert.equal(second.payment.status, "PENDING");
    });

    it("PAY-T26/T27 pending payments and reversal entries can't be reversed", async () => {
      const { payment } = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "1000" });
      await expectError(svc.requestReversal(B, payment.id, ids.treasurer, { reason: "Not yet approved" }), 409, "PAYMENT_NOT_REVERSIBLE");
      const approved = await recordAndApprove(ids.apt101, "1000");
      const reversal = await svc.requestReversal(B, approved.id, ids.treasurer, { reason: "Wrong apartment" });
      await svc.approvePayment(B, reversal.payment.id, ids.adminB, { confirm: true });
      await expectError(svc.requestReversal(B, reversal.payment.id, ids.treasurer, { reason: "Reverse the reversal" }), 409, "REVERSAL_NOT_REVERSIBLE");
      await expectError(svc.requestReversal(B, approved.id, ids.adminB, { reason: "Admins without treasurer role" }), 403, "FORBIDDEN");
    });

    it("PAY-T28 a reversal whose allocations differ from the original is not approved", async () => {
      const original = await recordAndApprove(ids.apt101, "8000"); // Oct 5000 + Nov 3000
      const db = await adminConnection();
      try {
        const [result] = await db.query<import("mysql2").ResultSetHeader>(
          "INSERT INTO payments (building_id, apartment_id, amount_cents, payment_date, entry_type, original_payment_id, correction_reason, created_by) VALUES (1, 11, 8000, '2026-12-01', 'REVERSAL', ?, 'tampered', 3)",
          [original.id],
        );
        await db.query("INSERT INTO payment_allocations (building_id, apartment_id, payment_id, apartment_due_id, amount_cents) VALUES (1, 11, ?, ?, 8000)", [result.insertId, ids.dec101]);
        await expectError(svc.approvePayment(B, String(result.insertId), ids.adminB, { confirm: true }), 409, "REVERSAL_MISMATCH");
      } finally {
        await db.end();
      }
      assert.equal((await balanceOf(ids.apt101)).balanceCents, "22000");
    });

    it("PAY-T29 approved payments can't be edited or deleted (API and database)", async () => {
      const approved = await recordAndApprove(ids.apt101, "2000");
      assert.throws(() => svc.refuseModification(), (e: { status: number; code: string }) => e.status === 405 && e.code === "PAYMENT_IMMUTABLE");
      await assert.rejects(sql("UPDATE payments SET amount_cents = 1 WHERE id = ?", [approved.id]), /PAYMENT_IMMUTABLE/);
      await assert.rejects(sql("UPDATE payments SET status = 'PENDING', reviewed_by = NULL, reviewed_at = NULL WHERE id = ?", [approved.id]), /PAYMENT_IMMUTABLE/);
      await assert.rejects(sql("DELETE FROM payments WHERE id = ?", [approved.id]), /PAYMENT_DELETE_FORBIDDEN/);
      await assert.rejects(sql("UPDATE payment_allocations SET amount_cents = 1 WHERE payment_id = ?", [approved.id]), /ALLOCATION_IMMUTABLE/);
      await assert.rejects(sql("DELETE FROM payment_allocations WHERE payment_id = ?", [approved.id]), /ALLOCATION_DELETE_FORBIDDEN/);
      await assert.rejects(sql("INSERT INTO payment_allocations (building_id, apartment_id, payment_id, apartment_due_id, amount_cents) VALUES (1, 11, ?, ?, 1)", [approved.id, ids.dec101]), /ALLOCATION_PAYMENT_NOT_PENDING/);
      await assert.rejects(sql("INSERT INTO payments (building_id, apartment_id, amount_cents, payment_date, status, created_by, reviewed_by, reviewed_at) VALUES (1, 11, 100, '2026-12-01', 'APPROVED', 3, 2, NOW(3))"), /PAYMENT_MUST_START_PENDING/);
      await assert.rejects(sql("INSERT INTO payments (building_id, apartment_id, amount_cents, payment_date, created_by) VALUES (1, 11, 0, '2026-12-01', 3)"), /chk_payment_amount/);
    });
  });

  describe("history, filters and integration contract", () => {
    it("filters by apartment, status, entry type and date with correct counts", async () => {
      const approved = await recordAndApprove(ids.apt101, "1000");
      await record(ids.treasurer, { apartmentId: ids.apt102, amountCents: "2000", paymentDate: "2026-11-15" });
      const rejected = await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "500" });
      await svc.rejectPayment(B, rejected.payment.id, ids.adminB, { reason: "Duplicate entry" });
      const reversal = await svc.requestReversal(B, approved.id, ids.treasurer, { reason: "Wrong amount" });
      await svc.approvePayment(B, reversal.payment.id, ids.adminB, { confirm: true });

      const all = await svc.listPayments(B, ids.treasurer, new URLSearchParams());
      assert.equal(all.total, 4);
      assert.deepEqual(all.stats, { pendingCount: 1, approvedCount: 2, rejectedCount: 1, confirmedTotalCents: "0" });
      assert.equal(all.permissions.canRecord, true);
      assert.equal(all.permissions.canReview, false);

      const apt102 = await svc.listPayments(B, ids.adminB, new URLSearchParams({ apartmentId: ids.apt102 }));
      assert.deepEqual(apt102.items.map((p) => p.apartmentNumber), ["102"]);
      const reversals = await svc.listPayments(B, ids.adminB, new URLSearchParams({ entryType: "REVERSAL" }));
      assert.deepEqual(reversals.items.map((p) => p.id), [reversal.payment.id]);
      const pending = await svc.listPayments(B, ids.adminB, new URLSearchParams({ status: "PENDING" }));
      assert.equal(pending.items.length, 1);
      assert.equal(pending.stats.approvedCount, 2, "status counts ignore the status filter");
      const november = await svc.listPayments(B, ids.adminB, new URLSearchParams({ dateFrom: "2026-11-01", dateTo: "2026-11-30" }));
      assert.deepEqual(november.items.map((p) => p.paymentDate), ["2026-11-15"]);
      const paged = await svc.listPayments(B, ids.adminB, new URLSearchParams({ pageSize: "2", page: "2" }));
      assert.equal(paged.items.length, 2);
      assert.equal(paged.total, 4);
    });

    it("exposes the Task 04 ledger contract with approvedAt and allocations", async () => {
      const approved = await recordAndApprove(ids.apt101, "12000");
      await record(ids.treasurer, { apartmentId: ids.apt101, amountCents: "100" });
      const confirmed = await withConn((c) => balances.listPaymentLedger(c, B));
      assert.equal(confirmed.length, 1);
      const entry = confirmed[0];
      assert.equal(entry.paymentId, approved.id);
      assert.equal(entry.buildingId, B);
      assert.equal(entry.apartmentId, ids.apt101);
      assert.equal(entry.status, "APPROVED");
      assert.ok(entry.approvedAt);
      assert.equal(entry.originalPaymentId, null);
      assert.deepEqual(entry.allocations, [{ apartmentDueId: ids.oct101, amountCents: "5000" }, { apartmentDueId: ids.nov101, amountCents: "7000" }]);
      const recent = await withConn((c) => balances.listRecentPaymentActivity(c, B, 10));
      assert.equal(recent.length, 2);
      const summary = await withConn((c) => balances.getApartmentFinancialSummary(c, B, ids.apt101));
      assert.equal(summary?.balanceCents, "18000");
      assert.equal(summary?.settlementStatus, "PARTIALLY_PAID");
    });
  });
});

async function withConn<T>(fn: (connection: import("mysql2/promise").PoolConnection) => Promise<T>): Promise<T> {
  const pool = (await import("@/lib/db")).default;
  const connection = await pool.getConnection();
  try {
    return await fn(connection);
  } finally {
    connection.release();
  }
}
