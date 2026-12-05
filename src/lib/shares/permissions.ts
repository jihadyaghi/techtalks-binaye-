// Building-level role lookup, using the team's schema (001_initial_auth_schema.sql):
// building_memberships -> membership_roles -> roles(code)
import "server-only";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

export type BuildingRole = "BUILDING_ADMIN" | "TREASURER" | "RESIDENT";

// A member can hold several roles. The strongest one decides what they can do.
const ROLE_PRIORITY: BuildingRole[] = ["BUILDING_ADMIN", "TREASURER", "RESIDENT"];

/**
 * The user's role in the building, or null when they have no ACTIVE membership,
 * their account is inactive, or the building is inactive.
 */
export async function getBuildingRole(
  connection: PoolConnection,
  userId: string,
  buildingId: string,
): Promise<BuildingRole | null> {
  const [rows] = await connection.execute<(RowDataPacket & { code: string })[]>(
    `SELECT r.code
       FROM building_memberships m
       JOIN buildings b         ON b.id = m.building_id
       JOIN users u             ON u.id = m.user_id
       JOIN membership_roles mr ON mr.membership_id = m.id
       JOIN roles r             ON r.id = mr.role_id
      WHERE m.building_id = ? AND m.user_id = ?
        AND m.status = 'ACTIVE' AND b.is_active = 1 AND u.is_active = 1`,
    [buildingId, userId],
  );
  const codes = new Set(rows.map((row) => row.code));
  return ROLE_PRIORITY.find((role) => codes.has(role)) ?? null;
}
