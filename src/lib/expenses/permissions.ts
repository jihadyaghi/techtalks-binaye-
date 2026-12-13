import "server-only";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import type { ExpenseRole } from "./types";
import { ExpenseError } from "./errors";

export async function getExpenseBuildingRole(connection: PoolConnection, userId: string, buildingId: string): Promise<ExpenseRole | null> {
  const [rows] = await connection.execute<(RowDataPacket & { code: string })[]>(
    `SELECT r.code FROM building_memberships m
       JOIN buildings b ON b.id=m.building_id JOIN users u ON u.id=m.user_id
       JOIN membership_roles mr ON mr.membership_id=m.id JOIN roles r ON r.id=mr.role_id
      WHERE m.building_id=? AND m.user_id=? AND m.status='ACTIVE' AND b.is_active=1 AND u.is_active=1`,
    [buildingId, userId],
  );
  const codes = new Set(rows.map(row => row.code));
  if (codes.has("BUILDING_ADMIN")) return "BUILDING_ADMIN";
  if (codes.has("TREASURER")) return "TREASURER";
  if (codes.has("RESIDENT")) return "RESIDENT";
  return null;
}

export async function requireExpenseRole(connection: PoolConnection, userId: string, buildingId: string, allowed: readonly ExpenseRole[]) {
  if (!/^\d+$/.test(buildingId)) throw new ExpenseError(400, "Building ID is invalid.", "INVALID_BUILDING");
  const role = await getExpenseBuildingRole(connection, userId, buildingId);
  if (!role || !allowed.includes(role)) throw new ExpenseError(403, "You do not have permission to access expenses for this building.", "FORBIDDEN");
  return role;
}
