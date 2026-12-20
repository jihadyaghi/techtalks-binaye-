import "server-only";

import type { PoolConnection } from "mysql2/promise";
import { HttpError } from "@/lib/http";
import { loadRoleCodes } from "@/lib/payments/permissions";

import type { MembershipAccess } from "./types";

export { membershipPermissionsFor } from "./policy";

export async function requireMembershipAccess(
  connection: PoolConnection,
  userId: string,
  buildingId: string,
  lock = false
): Promise<MembershipAccess> {
  const roles = await loadRoleCodes(
    connection,
    userId,
    buildingId,
    lock
  );

  if (!roles.has("BUILDING_ADMIN")) {
    throw new HttpError(
      403,
      "Only building administrators can manage building members.",
      "FORBIDDEN"
    );
  }

  return {
    userId,
    buildingId,
    roles,
  };
}