import "server-only";
import type {PoolConnection,RowDataPacket} from "mysql2/promise";
import {listBuildingApartmentBalances} from "@/lib/payments/balance-service";
import type {
  FinancialBuilding,
  FinancialPeriod,
  ApartmentStatistics,
  MonthlyFinancialMetrics,
  FinancialApartmentRow,
  PendingApprovals,
} from "./types";

export async function getFinancialBuilding(connection: PoolConnection,buildingId: string): Promise<FinancialBuilding | null> {
  const [rows] = await connection.execute<
    (RowDataPacket & {
      id: string;
      name: string;
      address: string | null;
      currency_code: string;
    })[]>(
    `SELECT
        CAST(id AS CHAR) AS id,
        name,
        address,
        currency_code
     FROM buildings
     WHERE id = ?
       AND is_active = 1
     LIMIT 1`,
    [buildingId]
  );
  const row = rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    currencyCode: row.currency_code,
  };
}

export async function getApartmentStatistics(connection: PoolConnection,buildingId: string): Promise<ApartmentStatistics> {
  const [rows] = await connection.execute<
    (RowDataPacket & {
      total_apartments: number;
      active_apartments: number;
    })[]>(
    `SELECT
        COUNT(*) AS total_apartments,
        COALESCE(
          SUM(
            CASE
              WHEN status = 'ACTIVE' THEN 1
              ELSE 0
            END
          ),
          0
        ) AS active_apartments
     FROM apartments
     WHERE building_id = ?`,
    [buildingId]
  );
  return {
    totalApartments: Number(rows[0]?.total_apartments ?? 0),
    activeApartments: Number(rows[0]?.active_apartments ?? 0),
  };
}
export async function getApprovedExpensesTotal(connection: PoolConnection,buildingId: string,billingMonth: string): Promise<string> {
  const [rows] = await connection.execute<
    (RowDataPacket & {
      total_cents: string;
    })[]>(
    `SELECT
        CAST(
          COALESCE(SUM(amount_cents), 0)
          AS CHAR
        ) AS total_cents
     FROM expenses
     WHERE building_id = ?
       AND billing_month = ?
       AND status = 'APPROVED'`,
    [buildingId, billingMonth]
  );
  return rows[0]?.total_cents ?? "0";
}
export async function getIssuedDuesTotal(connection: PoolConnection,buildingId: string,billingMonth: string): Promise<string> {
  const [rows] = await connection.execute<
    (RowDataPacket & {
      total_cents: string;
    })[]>(
    `SELECT
        CAST(
          COALESCE(SUM(d.amount_cents), 0)
          AS CHAR
        ) AS total_cents
     FROM apartment_dues d
     INNER JOIN dues_batches b
       ON b.id = d.batch_id
       AND b.building_id = d.building_id
     WHERE d.building_id = ?
       AND b.billing_month = ?
       AND b.status = 'ISSUED'`,
    [buildingId, billingMonth]
  );
  return rows[0]?.total_cents ?? "0";
}
export async function getApprovedPaymentTotals(connection: PoolConnection,buildingId: string,dateFrom: string,dateToExclusive: string): Promise<{
  approvedPaymentsCents: string;
  approvedReversalsCents: string;
  netApprovedPaymentsCents: string;
}> {
  const [rows] = await connection.execute<
    (RowDataPacket & {
      payment_cents: string;
      reversal_cents: string;
    })[]>(
    `SELECT
        CAST(
          COALESCE(
            SUM(
              CASE
                WHEN entry_type = 'PAYMENT'
                THEN amount_cents
                ELSE 0
              END
            ),
            0
          ) AS CHAR
        ) AS payment_cents,
        CAST(
          COALESCE(
            SUM(
              CASE
                WHEN entry_type = 'REVERSAL'
                THEN amount_cents
                ELSE 0
              END
            ),
            0
          ) AS CHAR
        ) AS reversal_cents
     FROM payments
     WHERE building_id = ?
       AND status = 'APPROVED'
       AND reviewed_at >= ?
       AND reviewed_at < ?`,
    [
      buildingId,
      dateFrom,
      dateToExclusive,
    ]
  );
  const payments = BigInt(rows[0]?.payment_cents ?? "0");
  const reversals = BigInt(rows[0]?.reversal_cents ?? "0");
  return {
    approvedPaymentsCents: payments.toString(),
    approvedReversalsCents: reversals.toString(),
    netApprovedPaymentsCents: (payments - reversals).toString(),
  };
}
export async function getMonthlyFinancialMetrics(connection: PoolConnection,buildingId: string,period: FinancialPeriod): Promise<MonthlyFinancialMetrics> {
  const approvedExpensesCents = await getApprovedExpensesTotal(connection,buildingId,period.billingMonth);
  const issuedDuesCents = await getIssuedDuesTotal(connection,buildingId,period.billingMonth);
  const payments = await getApprovedPaymentTotals(connection,buildingId,period.dateFrom,period.dateToExclusive);
  return {
    approvedExpensesCents,
    issuedDuesCents,
    ...payments,
  };
}
async function getApartmentsWithIssuedDues(connection: PoolConnection,buildingId: string): Promise<Set<string>> {
  const [rows] = await connection.execute<
    (RowDataPacket & {
      apartment_id: string;
    })[]>(
    `SELECT DISTINCT
        CAST(d.apartment_id AS CHAR)
          AS apartment_id
     FROM apartment_dues d
     INNER JOIN dues_batches b
       ON b.id = d.batch_id
       AND b.building_id = d.building_id
     WHERE d.building_id = ?
       AND b.status = 'ISSUED'`,
    [buildingId]
  );
  return new Set(rows.map((row) => row.apartment_id));
}
export async function getFinancialApartmentBalances(connection: PoolConnection,buildingId: string): Promise<FinancialApartmentRow[]> {
  const balances = await listBuildingApartmentBalances(connection,buildingId);
  const apartmentsWithDues = await getApartmentsWithIssuedDues(connection,buildingId);
  return balances.map((row) => {
    const balance = BigInt(row.balanceCents);
    const zero = BigInt(0);
    const outstanding = balance > zero ? balance : zero;
    const credit = balance < zero ? -balance : zero;
    return {
      apartmentId: row.apartmentId,
      apartmentNumber: row.apartmentNumber,
      totalIssuedCents: row.totalIssuedCents,
      totalConfirmedPaidCents: row.totalConfirmedPaidCents,
      balanceCents: balance.toString(),
      outstandingCents: outstanding.toString(),
      creditCents: credit.toString(),
      settlementStatus: !apartmentsWithDues.has(row.apartmentId) && balance === zero ? "NO_DUES" : row.settlementStatus,
    };
  });
}
export async function getPendingApprovals(connection: PoolConnection,buildingId: string): Promise<PendingApprovals> {
  const [rows] = await connection.execute<
    (RowDataPacket & {
      pending_expenses: number;
      pending_dues: number;
      pending_payments: number;
    })[]>(
    `SELECT
        (
          SELECT COUNT(*)
          FROM expenses
          WHERE building_id = ?
            AND status = 'PENDING'
        ) AS pending_expenses,
        (
          SELECT COUNT(*)
          FROM dues_batches
          WHERE building_id = ?
            AND status = 'DRAFT'
        ) AS pending_dues,
        (
          SELECT COUNT(*)
          FROM payments
          WHERE building_id = ?
            AND status = 'PENDING'
        ) AS pending_payments`,
    [
      buildingId,
      buildingId,
      buildingId,
    ]
  );
  const expenses = Number(rows[0]?.pending_expenses ?? 0);
  const dues = Number(rows[0]?.pending_dues ?? 0);
  const payments = Number(rows[0]?.pending_payments ?? 0);
  return {
    expenses,
    dues,
    payments,
    total: expenses + dues + payments,
  };
}