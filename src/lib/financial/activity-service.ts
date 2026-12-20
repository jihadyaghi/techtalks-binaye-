import "server-only";
import pool from "@/lib/db";
import { requireApiUser } from "@/lib/buildings/access";
import { requirePathId } from "@/lib/http";
import { requireBuildingFinancialAccess } from "./permissions";
import { getFinancialBuilding } from "./repository";
import { listFinancialActivity } from "./activity-repository";
import { notFound } from "./errors";
import type {FinancialActivityFilters,FinancialActivityResult} from "./types";

export async function getBuildingFinancialActivity(buildingId: string,filters: FinancialActivityFilters): Promise<FinancialActivityResult> {
  requirePathId(buildingId, "Building");
  const user = await requireApiUser();
  const connection = await pool.getConnection();
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    await requireBuildingFinancialAccess(connection,buildingId,user.id);
    const building = await getFinancialBuilding(connection,buildingId);
    if (!building) {
      throw notFound("Building");
    }
    const activity = await listFinancialActivity(connection,buildingId,filters);
    await connection.commit();
    return activity;
  } 
  catch (error) {
    await connection.rollback();
    throw error;
  } 
  finally {
    connection.release();
  }
}