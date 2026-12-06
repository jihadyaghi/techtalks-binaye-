import "server-only";
import type {PoolConnection,RowDataPacket} from "mysql2/promise";
import { ApartmentServiceError } from "./errors";
interface BuildingAccessRow extends RowDataPacket {
  id: string;
  is_active: number;
  number_of_floors: number | null;
  request_status: string | null;
}
interface MembershipAccessRow extends RowDataPacket {
  id: string;
}
export interface ApartmentBuildingAccess {
  buildingId: string;
  numberOfFloors: number | null;
}
export async function requireApartmentBuildingAccess(
  connection: PoolConnection,
  userId: string,
  buildingId: string
): Promise<ApartmentBuildingAccess> {
  const [memberships] = await connection.execute<MembershipAccessRow[]>(
      `SELECT bm.id
       FROM building_memberships bm
       INNER JOIN users u
         ON u.id = bm.user_id
       INNER JOIN membership_roles mr
         ON mr.membership_id = bm.id
       INNER JOIN roles r
         ON r.id = mr.role_id
       WHERE bm.user_id = ?
         AND bm.building_id = ?
         AND bm.status = 'ACTIVE'
         AND u.is_active = 1
         AND r.code = 'BUILDING_ADMIN'
       LIMIT 1
       FOR SHARE`,
      [userId, buildingId]
    );
  if (!memberships[0]) {
    throw new ApartmentServiceError("FORBIDDEN", "You do not have permission to manage apartments in this building", 403);
  }
  const [buildings] = await connection.execute<BuildingAccessRow[]>(
      `SELECT
          b.id,
          b.is_active,
          b.number_of_floors,
          br.status AS request_status
       FROM buildings b
       LEFT JOIN building_requests br
         ON br.approved_building_id = b.id
       WHERE b.id = ?
       LIMIT 1
       FOR SHARE`,
      [buildingId]
    );
  const building = buildings[0];
  if (!building) {
    throw new ApartmentServiceError("BUILDING_NOT_FOUND", "Building not found", 404);
  }
  if (building.is_active !== 1) {
    throw new ApartmentServiceError("BUILDING_INACTIVE", "This building is inactive", 403);
  }
  if (building.request_status !== "APPROVED") {
    throw new ApartmentServiceError("BUILDING_NOT_APPROVED", "This building has not been approved", 403);
  }
  return {
    buildingId: String(building.id),
    numberOfFloors: building.number_of_floors,
  };
}