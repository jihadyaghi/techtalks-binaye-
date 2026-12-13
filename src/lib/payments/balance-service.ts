// Reusable financial balance service (BIN-18 → Task 04). Apartment Statements and the Financial
// Dashboard should call these instead of writing their own balance SQL, so every screen agrees.
// Each function takes a connection: run it inside your own transaction when you need a stable view.
import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { computeFinancialPosition, settlementStatusFor, toSummary, type FinancialPosition } from "./balance";
import {
  getAllocationTotals,
  getApartment,
  getBuildingCurrency,
  getPendingPaymentsTotal,
  listApartmentBalanceTotals,
  listIssuedDues,
  listLedgerEntries,
} from "./repository";
import type { ApartmentFinancialSummary, PaymentLedgerEntry, PaymentStatus, SettlementStatus } from "./types";

/**
 * The confirmed financial position of one apartment. With lock = true the apartment's issued due rows
 * are locked FOR UPDATE (use inside a transaction that also holds the building finance lock).
 */
export async function loadFinancialPosition(connection: PoolConnection, buildingId: string, apartmentId: string, lock = false): Promise<FinancialPosition> {
  const dues = await listIssuedDues(connection, buildingId, apartmentId, lock);
  const totals = await getAllocationTotals(connection, buildingId, apartmentId);
  const pending = await getPendingPaymentsTotal(connection, buildingId, apartmentId);
  return computeFinancialPosition(dues, totals, pending);
}

/** Apartment statement header: issued, confirmed paid, balance or credit, settlement status, due lines. */
export async function getApartmentFinancialSummary(connection: PoolConnection, buildingId: string, apartmentId: string): Promise<ApartmentFinancialSummary | null> {
  const apartment = await getApartment(connection, buildingId, apartmentId);
  if (!apartment) return null;
  const position = await loadFinancialPosition(connection, buildingId, apartmentId);
  const currencyCode = await getBuildingCurrency(connection, buildingId);
  return toSummary(position, { buildingId, apartmentId, apartmentNumber: apartment.apartmentNumber, currencyCode });
}

export type ApartmentBalanceRow = {
  apartmentId: string;
  apartmentNumber: string;
  totalIssuedCents: string;
  totalConfirmedPaidCents: string;
  balanceCents: string;
  settlementStatus: SettlementStatus;
};

/** Every apartment's confirmed balance in one query — for the Financial Dashboard. */
export async function listBuildingApartmentBalances(connection: PoolConnection, buildingId: string): Promise<ApartmentBalanceRow[]> {
  const rows = await listApartmentBalanceTotals(connection, buildingId);
  return rows.map((row) => {
    const balance = row.issuedCents - row.confirmedPaidCents;
    return {
      apartmentId: row.apartmentId,
      apartmentNumber: row.apartmentNumber,
      totalIssuedCents: row.issuedCents.toString(),
      totalConfirmedPaidCents: row.confirmedPaidCents.toString(),
      balanceCents: balance.toString(),
      settlementStatus: settlementStatusFor(balance, row.confirmedPaidCents),
    };
  });
}

/** Payment and reversal records with allocations (defaults to APPROVED only = confirmed). */
export async function listPaymentLedger(
  connection: PoolConnection,
  buildingId: string,
  options: { apartmentId?: string; statuses?: PaymentStatus[]; dateFrom?: string; dateTo?: string; limit?: number } = {},
): Promise<PaymentLedgerEntry[]> {
  return listLedgerEntries(connection, buildingId, options);
}

/** Most recent payment activity of any status — for the dashboard activity feed. */
export async function listRecentPaymentActivity(connection: PoolConnection, buildingId: string, limit = 10): Promise<PaymentLedgerEntry[]> {
  return listLedgerEntries(connection, buildingId, { statuses: ["PENDING", "APPROVED", "REJECTED"], limit });
}
