// Payment permissions (BIN-18). Read from the database on every request, inside the caller's
// connection, using every role the user holds in the building (a member may be Admin and Treasurer).
import "server-only";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { forbidden } from "./errors";
import type { PaymentPermissions } from "./types";

export type RoleCode = "BUILDING_ADMIN" | "TREASURER" | "RESIDENT";

export function permissionsFor(roles: ReadonlySet<string>): PaymentPermissions {
  const admin = roles.has("BUILDING_ADMIN");
  const treasurer = roles.has("TREASURER");
  return {
    canView: admin || treasurer,
    canRecord: treasurer,
    canReview: admin,
    canRequestReversal: treasurer,
  };
}

/**
 * Role codes of an ACTIVE member of an active, approved building. An empty set means no access
 * (missing building, inactive user or membership) — callers answer 403 either way so ids can't be probed.
 */
export async function loadRoleCodes(connection: PoolConnection, userId: string, buildingId: string, lock = false): Promise<Set<string>> {
  const [rows] = await connection.execute<(RowDataPacket & { code: string })[]>(
    `SELECT r.code
       FROM building_memberships m
       JOIN users u ON u.id = m.user_id AND u.is_active = 1
       JOIN buildings b ON b.id = m.building_id AND b.is_active = 1
       JOIN membership_roles mr ON mr.membership_id = m.id
       JOIN roles r ON r.id = mr.role_id
      WHERE m.building_id = ? AND m.user_id = ? AND m.status = 'ACTIVE'
        AND EXISTS (SELECT 1 FROM building_requests br WHERE br.approved_building_id = b.id AND br.status = 'APPROVED')
      ${lock ? "FOR SHARE" : ""}`,
    [buildingId, userId],
  );
  return new Set(rows.map((row) => row.code));
}

export type PaymentAction = keyof PaymentPermissions;

const ACTION_MESSAGES: Record<PaymentAction, string> = {
  canView: "Only building administrators and treasurers can view payments.",
  canRecord: "Only treasurers can record payments.",
  canReview: "Only building administrators can approve or reject payments.",
  canRequestReversal: "Only treasurers can request payment reversals.",
};

export async function requirePaymentPermission(
  connection: PoolConnection,
  userId: string,
  buildingId: string,
  action: PaymentAction,
  lock = false,
): Promise<{ roles: Set<string>; permissions: PaymentPermissions }> {
  const roles = await loadRoleCodes(connection, userId, buildingId, lock);
  if (roles.size === 0) throw forbidden("You don't have access to this building.");
  const permissions = permissionsFor(roles);
  if (!permissions[action]) throw forbidden(ACTION_MESSAGES[action]);
  return { roles, permissions };
}

/**
 * Self-approval rule (PAY-25): the recorder may approve their own entry only when no other
 * active Building Admin of the building exists. Returns true when another approver is available.
 */
export async function otherApproverAvailable(connection: PoolConnection, buildingId: string, recorderId: string): Promise<boolean> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT 1
       FROM building_memberships m
       JOIN users u ON u.id = m.user_id AND u.is_active = 1
       JOIN membership_roles mr ON mr.membership_id = m.id
       JOIN roles r ON r.id = mr.role_id AND r.code = 'BUILDING_ADMIN'
      WHERE m.building_id = ? AND m.status = 'ACTIVE' AND m.user_id <> ?
      LIMIT 1`,
    [buildingId, recorderId],
  );
  return rows.length > 0;
}
