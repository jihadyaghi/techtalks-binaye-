// Building-level authorization for Monthly Dues (BIN-17), checked on the server for every request.
//   view (list, details, preview):   BUILDING_ADMIN or TREASURER
//   generate a draft:                TREASURER
//   issue or reject a draft:         BUILDING_ADMIN
// A member may hold several roles; each action checks the role it needs.
// Platform admins get no automatic access (same rule as share management).
import "server-only";
import type { PoolConnection } from "mysql2/promise";
import type { BuildingRole } from "@/lib/buildings/access";
import { loadRoleCodes } from "@/lib/payments/permissions";
import { DuesError } from "./errors";
import type { DuesPermissions } from "./types";

/** Roles of an ACTIVE member in an approved, active building. Empty when there is no access. */
export async function getDuesRoles(connection: PoolConnection, userId: string, buildingId: string, lock = false): Promise<Set<BuildingRole>> {
  return (await loadRoleCodes(connection, userId, buildingId, lock)) as Set<BuildingRole>;
}

export function permissionsFor(roles: Set<BuildingRole>): DuesPermissions {
  const canGenerate = roles.has("TREASURER");
  const canReview = roles.has("BUILDING_ADMIN");
  return { canView: canGenerate || canReview, canGenerate, canReview };
}

export async function requireDuesPermission(
  connection: PoolConnection,
  userId: string,
  buildingId: string,
  needed: keyof DuesPermissions,
  lock = false,
): Promise<DuesPermissions> {
  const permissions = permissionsFor(await getDuesRoles(connection, userId, buildingId, lock));
  if (!permissions.canView) {
    throw new DuesError(403, "You don't have access to monthly dues for this building.", "FORBIDDEN");
  }
  if (!permissions[needed]) {
    const message =
      needed === "canGenerate"
        ? "Only the building's treasurer can generate dues drafts."
        : "Only the building administrator can issue or reject dues drafts.";
    throw new DuesError(403, message, "FORBIDDEN");
  }
  return permissions;
}
