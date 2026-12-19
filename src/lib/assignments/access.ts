// Who is calling, and what may they do in this apartment's building?
import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { getCurrentUser as getSessionUser } from "@/lib/dal";
import { ApiError } from "./errors";
import { loadRoleCodes } from "@/lib/payments/permissions";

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
/**
 * Assignment management is restricted to active
 * building administrators.
 */
export async function getApartmentAccess(
  user: CurrentUser,
  apartmentId: string
): Promise<ApartmentAccess> {
  const connection = await pool.getConnection();

  try {
    const [apartments] =
      await connection.query<RowDataPacket[]>(
        `SELECT
           CAST(a.id AS CHAR) AS id,
           CAST(a.building_id AS CHAR) AS building_id,
           a.apartment_number
         FROM apartments a
         INNER JOIN buildings b
           ON b.id = a.building_id
         WHERE a.id = ?
           AND b.is_active = 1
           AND EXISTS (
             SELECT 1
             FROM building_requests br
             WHERE br.approved_building_id = b.id
               AND br.status = 'APPROVED'
           )
         LIMIT 1`,
        [apartmentId]
      );

    if (apartments.length === 0) {
      throw new ApiError(
        404,
        "Apartment not found."
      );
    }

    const apartment = apartments[0];

    const buildingId = String(
      apartment.building_id
    );

    const roles = await loadRoleCodes(
      connection,
      user.id,
      buildingId
    );

    if (!roles.has("BUILDING_ADMIN")) {
      throw new ApiError(
        403,
        "Only building administrators can access apartment assignments."
      );
    }

    return {
      apartmentId: String(apartment.id),
      buildingId,
      unitLabel: String(
        apartment.apartment_number
      ),
      canView: true,
      canManage: true,
    };
  } finally {
    connection.release();
  }
}

export function requireManage(access: ApartmentAccess) {
  if (!access.canManage) {
    throw new ApiError(403, "Only building administrators can change owners and tenants.");
  }
}
