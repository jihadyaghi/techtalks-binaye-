import "server-only";
import pool from "@/lib/db";
import { requireApiUser } from "@/lib/buildings/access";
import { requirePathId } from "@/lib/http";
import {
  forbidden,
  invalid,
  notFound,
  financialIntegrityError,
} from "@/lib/financial/errors";
import {getFinancialBuilding} from "@/lib/financial/repository";
import {
  parseFinancialPeriod,
  parseFinancialDateRange,
  parseFinancialPagination,
} from "@/lib/financial/validation";
import {requireStatementAccess} from "./permissions";
import {
  getStatementApartment,
  getOpeningBalance,
  listStatementTransactions,
  getCurrentStatementPosition,
} from "./repository";
import {calculateStatementLedger} from "./ledger";
import type {
  StatementAccess,
  StatementFilters,
  StatementPeriod,
  ApartmentStatementResult,
} from "./types";
import {
  protectResidentFinancialPosition,
  protectResidentStatementEntries,
  protectResidentStatementTransactions
} from "./privacy";

export function parseStatementFilters(params: URLSearchParams): StatementFilters {
  const period = parseFinancialPeriod(params);
  const dateRange = parseFinancialDateRange(params);
  const pagination = parseFinancialPagination(params);
  const dateFrom = dateRange.dateFrom ?? period.dateFrom;
  const dateToExclusive = dateRange.dateToExclusive ?? period.dateToExclusive;
  if (dateFrom >= dateToExclusive) {
    throw invalid("The statement end date must be after the start date.", "INVALID_DATE_RANGE");
  }
  const startTime = Date.parse(`${dateFrom}T00:00:00Z`);
  const endTime = Date.parse(`${dateToExclusive}T00:00:00Z`);
  const durationDays = (endTime - startTime) / (24 * 60 * 60 * 1000);
  if (!Number.isFinite(durationDays) || durationDays > 366) {
    throw invalid("The statement period cannot exceed 366 days.", "STATEMENT_PERIOD_TOO_LARGE");
  }
  if (params.has("billingMonth")) {
    throw invalid("Use the statement date range or year and month filters.", "UNSUPPORTED_STATEMENT_FILTER");
  }
  return {
    dateFrom,
    dateToExclusive,
    ...pagination,
  };
}
function resolveAuthorizedPeriod(access: StatementAccess,filters: StatementFilters): StatementPeriod {
  let dateFrom = filters.dateFrom;
  let dateToExclusive = filters.dateToExclusive;
  if (access.accessType === "RESIDENT") {
    if (!access.authorizedFrom) {
      throw forbidden("No authorized financial history is available.");
    }
    if (dateFrom < access.authorizedFrom) {
      dateFrom = access.authorizedFrom;
    }
    if (access.authorizedToExclusive && dateToExclusive > access.authorizedToExclusive) {
      dateToExclusive = access.authorizedToExclusive;
    }
  }
  if (dateFrom >= dateToExclusive) {
    throw forbidden("The requested period is outside your authorized apartment assignment.");
  }
  return {
    dateFrom,
    dateToExclusive,
  };
}
export async function getApartmentStatement(buildingId: string,apartmentId: string,filters: StatementFilters): Promise<ApartmentStatementResult> {
  requirePathId(buildingId, "Building");
  requirePathId(apartmentId, "Apartment");
  if (!Number.isSafeInteger(filters.page) || filters.page < 1 || !Number.isSafeInteger(filters.pageSize) || filters.pageSize < 1 || filters.pageSize > 100) {
    throw invalid("Invalid statement pagination.", "INVALID_PAGINATION");
  }
  if (filters.billingMonth !== undefined) {
    throw invalid("Billing-month filtering is not supported for the chronological statement.", "UNSUPPORTED_STATEMENT_FILTER");
  }
  const user = await requireApiUser();
  const connection = await pool.getConnection();
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const access = await requireStatementAccess(connection,buildingId,apartmentId,user.id);
    const period = resolveAuthorizedPeriod(access,filters);
    const building = await getFinancialBuilding(connection,buildingId);
    if (!building) {
      throw notFound("Building");
    }
    const apartment = await getStatementApartment(connection,buildingId,apartmentId);
    if (!apartment) {
      throw notFound("Apartment");
    }
    const openingBalanceCents = await getOpeningBalance(connection,buildingId,apartmentId,period.dateFrom);
    const transactions = await listStatementTransactions(
        connection,
        buildingId,
        apartmentId,
        period.dateFrom,
        period.dateToExclusive
      );
    const authorizedTransactions =
  access.accessType === "RESIDENT"
    ? protectResidentStatementTransactions(
        transactions,
        access.authorizedFrom!
      )
    : transactions;
const ledger = calculateStatementLedger({
  openingBalanceCents,
  transactions: authorizedTransactions,
});
    const currentPosition = await getCurrentStatementPosition(
        connection,
        buildingId,
        apartmentId
      );
    if (!currentPosition) {
      throw notFound("Apartment financial position");
    }
    const expectedClosingBalance = await getOpeningBalance(
        connection,
        buildingId,
        apartmentId,
        period.dateToExclusive
      );
    if (BigInt(ledger.totals.closingBalanceCents) !== BigInt(expectedClosingBalance)) {
      throw financialIntegrityError();
    }
    const authorizedEntries = access.accessType === "RESIDENT" ? protectResidentStatementEntries(ledger.entries) : ledger.entries;
    const authorizedPosition = access.accessType === "RESIDENT" ? protectResidentFinancialPosition(currentPosition) : currentPosition;
    const total = authorizedEntries.length;
    const totalPages = Math.ceil(total / filters.pageSize);
    const offset = (filters.page - 1) * filters.pageSize;
    const entries = authorizedEntries.slice(offset,offset + filters.pageSize);
    const result: ApartmentStatementResult = {
      building,
      apartment,
      period,
      totals: ledger.totals,
      currentPosition: authorizedPosition,
      entries,
      pagination: {
        page: filters.page,
        pageSize: filters.pageSize,
        total,
        totalPages,
      },
      generatedAt: new Date().toISOString(),
    };
    await connection.commit();
    return result;
  } 
  catch (error) {
    await connection.rollback();
    throw error;
  } 
  finally {
    connection.release();
  }
}