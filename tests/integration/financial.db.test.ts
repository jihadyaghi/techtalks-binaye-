import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import {
  after,
  before,
  beforeEach,
  describe,
  it,
} from "node:test";

import {
  createTestDatabase,
  resetPayments,
  testDb,
  ids,
} from "../support/payments-db.ts";

import type { Pool, PoolConnection } from "mysql2/promise";
import type { FinancialPeriod } from "@/lib/financial/types";

type FinancialRepository =
  typeof import("@/lib/financial/repository");

type StatementRepository =
  typeof import("@/lib/statements/repository");

type CollectionRepository =
  typeof import("@/lib/financial/collection-repository");

type ActivityRepository =
  typeof import("@/lib/financial/activity-repository");

type PaymentService =
  typeof import("@/lib/payments/service");

type Ledger =
  typeof import("@/lib/statements/ledger");

type Calculations =
  typeof import("@/lib/financial/calculations");

let pool: Pool;
let financial: FinancialRepository;
let statements: StatementRepository;
let collection: CollectionRepository;
let activity: ActivityRepository;
let payments: PaymentService;
let ledger: Ledger;
let calculations: Calculations;

const B = ids.building;
const A = ids.apt101;

const october: FinancialPeriod = {
  year: 2026,
  month: 10,
  billingMonth: "2026-10-01",
  dateFrom: "2026-10-01",
  dateToExclusive: "2026-11-01",
};

const december: FinancialPeriod = {
  year: 2026,
  month: 12,
  billingMonth: "2026-12-01",
  dateFrom: "2026-12-01",
  dateToExclusive: "2027-01-01",
};

async function withConnection<T>(
  callback: (connection: PoolConnection) => Promise<T>
): Promise<T> {
  const connection = await pool.getConnection();

  try {
    return await callback(connection);
  } finally {
    connection.release();
  }
}

async function recordPayment(amountCents: string) {
  return payments.recordPayment(
    B,
    ids.treasurer,
    {
      apartmentId: A,
      amountCents,
      paymentDate: "2026-12-01",
      paymentMethod: "CASH",
      allocationMode: "FIFO",
      idempotencyKey: randomUUID(),
    }
  );
}

async function approvePayment(amountCents: string) {
  const { payment } = await recordPayment(amountCents);

  return payments.approvePayment(
    B,
    payment.id,
    ids.adminB,
    { confirm: true }
  );
}

describe(
  "Financial database integration",
  {
    skip: !testDb.enabled && "set TEST_DB_HOST to run",
  },
  () => {
    before(async () => {
      await createTestDatabase();

      process.env.DB_HOST = testDb.host;
      process.env.DB_PORT = String(testDb.port);
      process.env.DB_USER = testDb.user;
      process.env.DB_PASSWORD = testDb.password;
      process.env.DB_NAME = testDb.name;

      pool = (await import("@/lib/db")).default;

      financial = await import(
        "@/lib/financial/repository"
      );

      statements = await import(
        "@/lib/statements/repository"
      );

      collection = await import(
        "@/lib/financial/collection-repository"
      );

      activity = await import(
        "@/lib/financial/activity-repository"
      );

      payments = await import(
        "@/lib/payments/service"
      );

      ledger = await import(
        "@/lib/statements/ledger"
      );

      calculations = await import(
        "@/lib/financial/calculations"
      );
    });

    after(async () => {
      await pool?.end();
    });

    beforeEach(async () => {
      await resetPayments();
    });

    // ----------------------------------------
    // Building and apartment information
    // ----------------------------------------

    it("FIN-DB01 loads the correct building", async () => {
      const result = await withConnection(
        (c) => financial.getFinancialBuilding(c, B)
      );

      assert.equal(result?.id, B);
      assert.equal(result?.name, "Cedar Tower");
      assert.equal(result?.currencyCode, "USD");
    });

    it("FIN-DB02 counts building apartments", async () => {
      const result = await withConnection(
        (c) => financial.getApartmentStatistics(c, B)
      );

      assert.equal(result.totalApartments, 2);
      assert.equal(result.activeApartments, 2);
    });

    it("FIN-DB03 isolates apartment information", async () => {
      const result = await withConnection(
        (c) =>
          statements.getStatementApartment(
            c,
            B,
            ids.apt201
          )
      );

      assert.equal(result, null);
    });

    // ----------------------------------------
    // Financial dashboard
    // ----------------------------------------

    it("FIN-DB04 calculates issued October dues", async () => {
      const result = await withConnection(
        (c) =>
          financial.getIssuedDuesTotal(
            c,
            B,
            october.billingMonth
          )
      );

      assert.equal(result, "15000");
    });

    it("FIN-DB05 includes supplemental adjustments", async () => {
      const result = await withConnection(
        (c) =>
          financial.getIssuedDuesTotal(
            c,
            B,
            december.billingMonth
          )
      );

      assert.equal(result, "12000");
    });

    it("FIN-DB06 excludes draft dues", async () => {
      const result = await withConnection(
        (c) =>
          financial.getIssuedDuesTotal(
            c,
            B,
            "2027-01-01"
          )
      );

      assert.equal(result, "0");
    });

    it("FIN-DB07 calculates initial apartment balances", async () => {
      const result = await withConnection(
        (c) =>
          financial.getFinancialApartmentBalances(c, B)
      );

      assert.equal(result.length, 2);

      assert.equal(
        result.find((r) => r.apartmentId === A)
          ?.balanceCents,
        "30000"
      );

      assert.equal(
        result.find(
          (r) => r.apartmentId === ids.apt102
        )?.balanceCents,
        "7000"
      );
    });

    it("FIN-DB08 reconciles building financial totals", async () => {
      const rows = await withConnection(
        (c) =>
          financial.getFinancialApartmentBalances(c, B)
      );

      const position =
        calculations.calculateBuildingPosition(rows);

      assert.equal(
        position.totalIssuedDuesCents,
        "37000"
      );

      assert.equal(
        position.totalNetPaymentsCents,
        "0"
      );

      assert.equal(
        position.totalOutstandingCents,
        "37000"
      );

      assert.equal(position.totalCreditsCents, "0");
      assert.equal(position.netReceivableCents, "37000");
    });

    // ----------------------------------------
    // Payment integration
    // ----------------------------------------

    it("FIN-DB09 ignores pending payments in balances", async () => {
      await recordPayment("5000");

      const result = await withConnection(
        (c) =>
          statements.getCurrentStatementPosition(c, B, A)
      );

      assert.equal(result?.balanceCents, "30000");
      assert.equal(result?.totalNetPaymentsCents, "0");
    });

    it("FIN-DB10 approved payments reduce balances", async () => {
      await approvePayment("5000");

      const result = await withConnection(
        (c) =>
          statements.getCurrentStatementPosition(c, B, A)
      );

      assert.equal(result?.balanceCents, "25000");
      assert.equal(result?.totalNetPaymentsCents, "5000");
    });

    it("FIN-DB11 rejected payments do not affect balances", async () => {
      const { payment } = await recordPayment("5000");

      await payments.rejectPayment(
        B,
        payment.id,
        ids.adminB,
        { reason: "Integration test rejection" }
      );

      const result = await withConnection(
        (c) =>
          statements.getCurrentStatementPosition(c, B, A)
      );

      assert.equal(result?.balanceCents, "30000");
    });

    it("FIN-DB12 approved reversals restore balances", async () => {
      const original = await approvePayment("5000");

      const reversal = await payments.requestReversal(
        B,
        original.id,
        ids.treasurer,
        { reason: "Integration test correction" }
      );

      await payments.approvePayment(
        B,
        reversal.payment.id,
        ids.adminB,
        { confirm: true }
      );

      const result = await withConnection(
        (c) =>
          statements.getCurrentStatementPosition(c, B, A)
      );

      assert.equal(result?.balanceCents, "30000");
      assert.equal(result?.totalNetPaymentsCents, "0");
    });

    // ----------------------------------------
    // Collection rate
    // ----------------------------------------

    it("FIN-DB13 calculates zero initial collection", async () => {
      const result = await withConnection(
        (c) => collection.getCollectionRate(c, B, october)
      );

      assert.equal(result.eligibleDuesCents, "15000");
      assert.equal(result.effectiveAllocatedCents, "0");
      assert.equal(result.percentage, 0);
    });

    it("FIN-DB14 excludes pending allocations", async () => {
      await recordPayment("5000");

      const result = await withConnection(
        (c) => collection.getCollectionRate(c, B, october)
      );

      assert.equal(result.effectiveAllocatedCents, "0");
      assert.equal(result.percentage, 0);
    });

    it("FIN-DB15 calculates approved collection", async () => {
      await approvePayment("5000");

      const result = await withConnection(
        (c) => collection.getCollectionRate(c, B, october)
      );

      assert.equal(result.effectiveAllocatedCents, "5000");
      assert.equal(result.percentage, 33.33);
    });

    it("FIN-DB16 excludes negative dues from eligible collection", async () => {
      const result = await withConnection(
        (c) => collection.getCollectionRate(c, B, december)
      );

      assert.equal(result.eligibleDuesCents, "15000");
    });

    // ----------------------------------------
    // Apartment statements
    // ----------------------------------------

    it("FIN-DB17 calculates the December opening balance", async () => {
      const result = await withConnection(
        (c) =>
          statements.getOpeningBalance(
            c,
            B,
            A,
            "2026-12-01"
          )
      );

      assert.equal(result, "15000");
    });

    it("FIN-DB18 loads December issued transactions", async () => {
      const result = await withConnection(
        (c) =>
          statements.listStatementTransactions(
            c,
            B,
            A,
            "2026-12-01",
            "2027-01-01"
          )
      );

      assert.equal(result.length, 1);
      assert.equal(result[0].type, "DUE");
      assert.equal(result[0].signedAmountCents, "15000");
      assert.equal(result[0].originDate, "2026-12-01");
    });

    it("FIN-DB19 reconciles statement and current balance", async () => {
      await approvePayment("5000");

      await withConnection(async (c) => {
        const openingBalanceCents =
          await statements.getOpeningBalance(
            c,
            B,
            A,
            "2026-01-01"
          );

        const transactions =
          await statements.listStatementTransactions(
            c,
            B,
            A,
            "2026-01-01",
            "2100-01-01"
          );

        const result = ledger.calculateStatementLedger({openingBalanceCents,transactions});

        const current =
          await statements.getCurrentStatementPosition(
            c,
            B,
            A
          );

        assert.equal(
          result.totals.closingBalanceCents,
          "25000"
        );

        assert.equal(
          result.totals.closingBalanceCents,
          current?.balanceCents
        );
      });
    });

    // ----------------------------------------
    // Activity and pending approvals
    // ----------------------------------------

    it("FIN-DB20 counts pending approvals", async () => {
      await recordPayment("1000");

      const result = await withConnection(
        (c) => financial.getPendingApprovals(c, B)
      );

      assert.equal(result.expenses, 0);
      assert.equal(result.dues, 1);
      assert.equal(result.payments, 1);
      assert.equal(result.total, 2);
    });

    it("FIN-DB21 loads approved payment activity", async () => {
      await approvePayment("5000");

      const result = await withConnection(
        (c) =>
          activity.listFinancialActivity(c, B, {
            page: 1,
            pageSize: 20,
            type: "PAYMENT_APPROVED",
          })
      );

      assert.equal(result.total, 1);
      assert.equal(result.items[0].buildingId, B);
      assert.equal(result.items[0].apartmentId, A);
      assert.equal(result.items[0].amountCents, "5000");
    });

    it("FIN-DB22 isolates financial activity by building", async () => {
      await approvePayment("5000");

      const result = await withConnection(
        (c) =>
          activity.listFinancialActivity(
            c,
            ids.otherBuilding,
            {
              page: 1,
              pageSize: 20,
              type: "PAYMENT_APPROVED",
            }
          )
      );

      assert.equal(result.total, 0);
      assert.equal(result.items.length, 0);
    });
  }
);