// Building context and roles for the signed-in user, using the team schema:
// buildings, building_memberships (status), membership_roles, roles(code).
import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { HttpError } from "@/lib/http";

export type BuildingRole = "BUILDING_ADMIN" | "TREASURER" | "RESIDENT";

// A member can hold several roles. This order is used for labels and default pages.
const ROLE_PRIORITY: BuildingRole[] = ["BUILDING_ADMIN", "TREASURER", "RESIDENT"];

export function strongestRole(codes: Iterable<string>): BuildingRole | null {
  const set = new Set(codes);
  return ROLE_PRIORITY.find((role) => set.has(role)) ?? null;
}

export const ROLE_LABELS: Record<BuildingRole, string> = {
  BUILDING_ADMIN: "Building Admin",
  TREASURER: "Treasurer",
  RESIDENT: "Resident",
};

export type BuildingContext = {
  building: { id: string; name: string; address: string | null };
  /** The strongest role: use it only for a default view or label, never to decide a permission. */
  role: BuildingRole;
  /** Every role held in the building, strongest first. Permissions are the union of all of them. */
  roles: BuildingRole[];
};

/**
 * The user's role in an active building, or null when the building doesn't exist,
 * is inactive, or the user has no ACTIVE membership there.
 * Platform admins get no automatic access (Sprint 2 rule: not assumed without an approved policy).
 */
export async function getBuildingContext(userId: string, buildingId: string): Promise<BuildingContext | null> {
  if (
  !/^[1-9]\d{0,19}$/.test(buildingId) ||
  BigInt(buildingId) > BigInt("18446744073709551615")
) {
  return null;
}
  const [rows] = await pool.execute<(RowDataPacket & { id: string; name: string; address: string | null; code: string | null })[]>(
    `SELECT CAST(b.id AS CHAR) AS id,
       b.name,
       b.address,
       r.code
FROM buildings b
JOIN building_memberships m
  ON m.building_id = b.id
  AND m.user_id = ?
  AND m.status = 'ACTIVE'
JOIN users u
  ON u.id = m.user_id
  AND u.is_active = 1
LEFT JOIN membership_roles mr
  ON mr.membership_id = m.id
LEFT JOIN roles r
  ON r.id = mr.role_id
WHERE b.id = ?
  AND b.is_active = 1
  AND EXISTS (
    SELECT 1
    FROM building_requests br
    WHERE br.approved_building_id = b.id
      AND br.status = 'APPROVED'
  )`,
    [userId, buildingId],
  );
  if (rows.length === 0) return null;
  const codes = new Set(rows.map((row) => row.code));
  const roles = ROLE_PRIORITY.filter((role) => codes.has(role));
  if (roles.length === 0) return null;
  return { building: { id: String(rows[0].id), name: rows[0].name, address: rows[0].address }, role: roles[0], roles };
}

export type UserBuilding = { id: string; name: string; address: string | null; role: BuildingRole };

/** Active buildings where the user has an ACTIVE membership, for the dashboard. */
export async function listUserBuildings(userId: string): Promise<UserBuilding[]> {
  const [rows] = await pool.execute<(RowDataPacket & { id: string; name: string; address: string | null; codes: string | null })[]>(
    `SELECT CAST(b.id AS CHAR) AS id,
       b.name,
       b.address,
       GROUP_CONCAT(r.code) AS codes
FROM buildings b
JOIN building_memberships m
  ON m.building_id = b.id
  AND m.user_id = ?
  AND m.status = 'ACTIVE'
JOIN users u
  ON u.id = m.user_id
  AND u.is_active = 1
LEFT JOIN membership_roles mr
  ON mr.membership_id = m.id
LEFT JOIN roles r
  ON r.id = mr.role_id
WHERE b.is_active = 1
  AND EXISTS (
    SELECT 1
    FROM building_requests br
    WHERE br.approved_building_id = b.id
      AND br.status = 'APPROVED'
  )
GROUP BY b.id, b.name, b.address
ORDER BY b.name`,
    [userId],
  );
  return rows.flatMap((row) => {
    const role = strongestRole((row.codes ?? "").split(",").filter(Boolean));
    return role ? [{ id: String(row.id), name: row.name, address: row.address, role }] : [];
  });
}

/** For API routes: the signed-in user's id, or 401. */
export async function requireApiUser(): Promise<{ id: string; name: string }> {
  const user = await getCurrentUser();
  if (!user?.id) throw new HttpError(401, "Your session has ended. Please sign in again.", "UNAUTHENTICATED");
  return { id: String(user.id), name: user.name ?? "" };
}

/**
 * For API routes: the user's context in the building, or 403 when they have no access.
 * Buildings the user can't see get the same 403 as missing ones, so IDs can't be probed.
 */
export async function requireBuildingRole(userId: string, buildingId: string, allowed: readonly BuildingRole[]): Promise<BuildingContext> {
  const context = await getBuildingContext(userId, buildingId);
  if (!context) throw new HttpError(403, "You don't have access to this building.", "FORBIDDEN");
  if (!context.roles.some((role) => allowed.includes(role))) {
    throw new HttpError(403, "Your role in this building doesn't allow this action.", "FORBIDDEN");
  }
  return context;
}
