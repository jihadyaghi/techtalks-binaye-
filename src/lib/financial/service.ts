import "server-only";
import pool from "@/lib/db";
import { requirePathId } from "@/lib/http";
import {requireBuildingFinancialAccess} from "./permissions";
import {
  getFinancialBuilding,
  getApartmentStatistics,
  getMonthlyFinancialMetrics,
  getFinancialApartmentBalances,
  getPendingApprovals,
} from "./repository";
import {notFound,financialIntegrityError} from "./errors";
import type {
  FinancialPeriod,
  FinancialApartmentRow,
  BuildingFinancialPosition,
  BuildingFinancialSummary,
  SettlementStatistics,
  CollectionRate,
} from "./types";

export function calculateBuildingPosition(apartments: FinancialApartmentRow[]): BuildingFinancialPosition {
  let totalIssued = BigInt(0);
  let totalNetPayments = BigInt(0);
  let totalOutstanding = BigInt(0);
  let totalCredits = BigInt(0);
  const zero = BigInt(0);
  for (const apartment of apartments) {
    const issued = BigInt(apartment.totalIssuedCents);
    const paid = BigInt(apartment.totalConfirmedPaidCents);
    const balance = BigInt(apartment.balanceCents);
    if (issued - paid !== balance) {
      throw financialIntegrityError();
    }
    totalIssued += issued;
    totalNetPayments += paid;
    if (balance > zero) {
      totalOutstanding += balance;
    }
    if (balance < zero) {
      totalCredits += -balance;
    }
  }
  const netReceivable = totalOutstanding - totalCredits;
  if (totalIssued - totalNetPayments !== netReceivable) {
    throw financialIntegrityError();
  }
  return {
    totalIssuedDuesCents: totalIssued.toString(),
    totalNetPaymentsCents: totalNetPayments.toString(),
    totalOutstandingCents: totalOutstanding.toString(),
    totalCreditsCents: totalCredits.toString(),
    netReceivableCents: netReceivable.toString(),
  };
}
export function calculateSettlementStatistics(apartments: FinancialApartmentRow[]): SettlementStatistics {
  const statistics: SettlementStatistics = {
    paid: 0,
    partiallyPaid: 0,
    unpaid: 0,
    credit: 0,
    noDues: 0,
  };
  for (const apartment of apartments) {
    switch (apartment.settlementStatus) {
      case "PAID": statistics.paid++;
        break;
      case "PARTIALLY_PAID": statistics.partiallyPaid++;
        break;
      case "UNPAID": statistics.unpaid++;
        break;
      case "CREDIT": statistics.credit++;
        break;
      case "NO_DUES": statistics.noDues++;
        break;
      default: throw financialIntegrityError();
    }
  }
  return statistics;
}
function unavailableCollectionRate(): CollectionRate {
  return {
    eligibleDuesCents: "0",
    effectiveAllocatedCents: "0",
    percentage: null,
  };
}
export async function getBuildingFinancialSummary(buildingId: string, period: FinancialPeriod): Promise<BuildingFinancialSummary> {
  requirePathId(buildingId, "Building");
  const connection = await pool.getConnection();
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const access = await requireBuildingFinancialAccess(connection,buildingId);
    const building = await getFinancialBuilding(connection,buildingId);
    if (!building) {
      throw notFound("Building");
    }
    const apartments = await getApartmentStatistics(connection,buildingId);
    const monthly = await getMonthlyFinancialMetrics(connection,buildingId,period);
    const apartmentBalances = await getFinancialApartmentBalances(connection,buildingId);
    const position = calculateBuildingPosition(apartmentBalances);
    const settlement = calculateSettlementStatistics(apartmentBalances);
    const pendingApprovals = access.permissions.canViewPendingApprovals ? await getPendingApprovals(connection,buildingId)
        : {
            expenses: 0,
            dues: 0,
            payments: 0,
            total: 0,
          };
    const collectionRate = unavailableCollectionRate();
    const summary: BuildingFinancialSummary = {
      building,
      period,
      apartments,
      monthly,
      position,
      settlement,
      pendingApprovals,
      collectionRate,
      apartmentBalances,
      permissions: access.permissions,
      generatedAt: new Date().toISOString(),
    };
    await connection.commit();
    return summary;
  } 
  catch (error) {
    await connection.rollback();
    throw error;
  } 
  finally {
    connection.release();
  }
}