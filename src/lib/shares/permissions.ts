import "server-only";
import type {
  PoolConnection,
  RowDataPacket,
} from "mysql2/promise";

export type BuildingRole =
  | "BUILDING_ADMIN"
  | "TREASURER"
  | "RESIDENT";

const ROLE_PRIORITY: BuildingRole[] = [
  "BUILDING_ADMIN",
  "TREASURER",
  "RESIDENT",
];

export async function getBuildingRole(
  connection: PoolConnection,
  userId: string,
  buildingId: string
): Promise<BuildingRole | null> {
  const [rows] = await connection.execute<
    (RowDataPacket & { code: string })[]
  >(
    `SELECT r.code
     FROM building_memberships m
     JOIN users u ON u.id = m.user_id
     JOIN membership_roles mr ON mr.membership_id = m.id
     JOIN roles r ON r.id = mr.role_id
     WHERE m.building_id = ?
       AND m.user_id = ?
       AND m.status = 'ACTIVE'
       AND u.is_active = 1
     FOR SHARE`,
    [buildingId, userId]
  );

  const codes = new Set(
    rows.map((row) => row.code)
  );

  const role =
    ROLE_PRIORITY.find((role) => codes.has(role)) ?? null;

  if (!role) {
    return null;
  }

  const [buildings] = await connection.execute<
    RowDataPacket[]
  >(
    `SELECT b.id
     FROM buildings b
     JOIN building_requests br
       ON br.approved_building_id = b.id
     WHERE b.id = ?
       AND b.is_active = 1
       AND br.status = 'APPROVED'
     LIMIT 1`,
    [buildingId]
  );

  return buildings.length > 0 ? role : null;
}