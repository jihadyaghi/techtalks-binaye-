import "server-only";

import pool from "@/lib/db";
import { requireApiUser } from "@/lib/buildings/access";
import { requirePathId } from "@/lib/http";

import {
  requireBuildingFinancialAccess,
} from "./permissions";

import {
  getFinancialBuilding,
  getApartmentStatistics,
  getMonthlyFinancialMetrics,
  getFinancialApartmentBalances,
  getPendingApprovals,
} from "./repository";

import { notFound } from "./errors";

import type {
  FinancialPeriod,
  BuildingFinancialSummary,
} from "./types";

import { getCollectionRate } from "./collection-repository";

import {
  calculateBuildingPosition,
  calculateSettlementStatistics,
} from "./calculations";

export {
  calculateBuildingPosition,
  calculateSettlementStatistics,
} from "./calculations";

export async function getBuildingFinancialSummary(
  buildingId: string,
  period: FinancialPeriod
): Promise<BuildingFinancialSummary> {
  requirePathId(buildingId, "Building");

  const user = await requireApiUser();
  const connection = await pool.getConnection();

  try {
    await connection.query(
      "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"
    );

    await connection.query(
      "START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY"
    );

    const access =
      await requireBuildingFinancialAccess(
        connection,
        buildingId,
        user.id
      );

    const building =
      await getFinancialBuilding(
        connection,
        buildingId
      );

    if (!building) {
      throw notFound("Building");
    }

    const apartments =
      await getApartmentStatistics(
        connection,
        buildingId
      );

    const monthly =
      await getMonthlyFinancialMetrics(
        connection,
        buildingId,
        period
      );

    const apartmentBalances =
      await getFinancialApartmentBalances(
        connection,
        buildingId
      );

    const position =
      calculateBuildingPosition(
        apartmentBalances
      );

    const settlement =
      calculateSettlementStatistics(
        apartmentBalances
      );

    const pendingApprovals =
      access.permissions.canViewPendingApprovals
        ? await getPendingApprovals(
            connection,
            buildingId
          )
        : {
            expenses: 0,
            dues: 0,
            payments: 0,
            total: 0,
          };

    const collectionRate =
      await getCollectionRate(
        connection,
        buildingId,
        period
      );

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
  } catch (error) {
    await connection.rollback();

    throw error;
  } finally {
    connection.release();
  }
}