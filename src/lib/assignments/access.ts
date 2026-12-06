// Who is calling, and what may they do in this apartment's building?
import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { getCurrentUser as getSessionUser } from "@/lib/dal";
import { ApiError } from "./errors";

export type CurrentUser = { id: string; name: string; isPlatformAdmin: boolean };

/**
 * The logged-in user, using the team's auth (BIN-4, Auth.js + MySQL sessions).
 * Throws 401 if nobody is logged in or the session was revoked/expired.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new ApiError(401, "Please log in.");
  }
  const [accounts] = await pool.execute<RowDataPacket[]>(
    `SELECT is_active, is_platform_admin
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [user.id]
  );
  const account = accounts[0];
  if (!account || Number(account.is_active) !== 1) {
    throw new ApiError(403, "Your account is inactive.");
  }
  return {
    id: user.id,
    name: user.name ?? "",
    isPlatformAdmin: Number(account.is_platform_admin) === 1,
  };
}

export type ApartmentAccess = {
  apartmentId: string;
  buildingId: string;
  unitLabel: string;
  canView: boolean;
  canManage: boolean;
};

/**
 * Building-level authorization for an apartment:
 *  - view:   platform admin, or an ACTIVE member of the apartment's building
 *  - manage: platform admin, or an ACTIVE member with the BUILDING_ADMIN role
 * Throws 404 if the apartment doesn't exist, 403 if the user can't view it.
 */
export async function getApartmentAccess(user: CurrentUser, apartmentId: string): Promise<ApartmentAccess> {
  const [apartments] = await pool.query<RowDataPacket[]>(
  `SELECT
      a.id,
      a.building_id,
      a.apartment_number
   FROM apartments a
   INNER JOIN buildings b
     ON b.id = a.building_id
   INNER JOIN building_requests br
     ON br.approved_building_id = b.id
   WHERE a.id = ?
     AND b.is_active = 1
     AND br.status = 'APPROVED'
   LIMIT 1`,
  [apartmentId]
  );
  if (apartments.length === 0) throw new ApiError(404, "Apartment not found.");
  const apt = apartments[0];

  let canView = user.isPlatformAdmin;
  let canManage = user.isPlatformAdmin;

  if (!user.isPlatformAdmin) {
    const [memberships] = await pool.query<RowDataPacket[]>(
      `SELECT m.id,
              MAX(r.code = 'BUILDING_ADMIN') AS is_admin
         FROM building_memberships m
         LEFT JOIN membership_roles mr ON mr.membership_id = m.id
         LEFT JOIN roles r ON r.id = mr.role_id
        WHERE m.building_id = ? AND m.user_id = ? AND m.status = 'ACTIVE'
        GROUP BY m.id`,
      [apt.building_id, user.id],
    );
    if (memberships.length > 0) {
      canView = true;
      canManage = Number(memberships[0].is_admin) === 1;
    }
  }

  if (!canView) throw new ApiError(403, "You don't have access to this building.");
  return {
    apartmentId: String(apt.id),
    buildingId: String(apt.building_id),
    unitLabel: String(apt.apartment_number),
    canView,
    canManage,
  };
}

export function requireManage(access: ApartmentAccess) {
  if (!access.canManage) {
    throw new ApiError(403, "Only building administrators can change owners and tenants.");
  }
}
