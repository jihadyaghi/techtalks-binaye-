import "server-only";
import type {PoolConnection,RowDataPacket} from "mysql2/promise";
import pool from "@/lib/db";
import type { CreateBuildingRequestInput } from "./types";

export interface DuplicateBuilding {
  id: string;
  name: string;
  city: string;
  area: string;
  street: string;
  building_number: string | null;
}
interface DuplicateBuildingRow extends RowDataPacket, DuplicateBuilding {}
export interface DuplicateDetectionResult {
  hasPotentialDuplicates: boolean;
  existingBuildings: DuplicateBuilding[];
  pendingRequests: DuplicateBuilding[];
}
export async function detectPotentialDuplicates(
  input: CreateBuildingRequestInput,
  excludeRequestId: string | null = null,
  connection?: PoolConnection
): Promise<DuplicateDetectionResult> {
  const db = connection ?? pool;
  const buildingNumber = input.building_number ?? null;
  const params = [
    input.city,
    input.area,
    input.street,
    input.name,
    buildingNumber,
    buildingNumber,
  ];
  const [existingBuildings] = await db.execute<DuplicateBuildingRow[]>(
      `SELECT
          id,
          name,
          city,
          area,
          street,
          building_number
       FROM buildings
       WHERE city = ?
         AND area = ?
         AND street = ?
         AND ( name = ?
           OR ( ? IS NOT NULL AND building_number = ?
           )
         )
       ORDER BY id DESC`,
      params
    );
  const [pendingRequests] =
    await db.execute<DuplicateBuildingRow[]>(
      `SELECT
          id,
          name,
          city,
          area,
          street,
          building_number
       FROM building_requests
       WHERE status = 'PENDING'
         AND city = ?
         AND area = ?
         AND street = ?
         AND ( name = ?
           OR ( ? IS NOT NULL AND building_number = ?
           )
         )
         AND (? IS NULL OR id <> ?)
       ORDER BY id DESC`,
      [
        ...params,
        excludeRequestId,
        excludeRequestId,
      ]
    );
  return {
    hasPotentialDuplicates:
      existingBuildings.length > 0 ||
      pendingRequests.length > 0,

    existingBuildings,
    pendingRequests,
  };
}