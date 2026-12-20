import "server-only";
import type {PoolConnection,RowDataPacket} from "mysql2/promise";
import { requirePathId } from "@/lib/http";
import {loadFinancialAccess} from "@/lib/financial/permissions";
import {forbidden} from "@/lib/financial/errors";
import type {ResidentApartment} from "@/lib/financial/types";
import type {StatementAccess} from "./types";

type AssignmentRow = RowDataPacket & {
  authorized_from: string;
  authorized_to_exclusive: string | null;
};
async function apartmentBelongsToBuilding(connection: PoolConnection,buildingId: string,apartmentId: string): Promise<boolean> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT 1
     FROM apartments
     WHERE id = ?
       AND building_id = ?
     LIMIT 1`,
    [
      apartmentId,
      buildingId,
    ]
  );
  return rows.length > 0;
}
async function getCurrentAssignment(connection: PoolConnection,apartmentId: string,userId: string): Promise<AssignmentRow | null> {
  const [rows] = await connection.execute<AssignmentRow[]>(
    `SELECT
        DATE_FORMAT(
          start_date,
          '%Y-%m-%d'
        ) AS authorized_from,
        CASE
          WHEN end_date IS NULL THEN NULL
          ELSE DATE_FORMAT(
            DATE_ADD(end_date, INTERVAL 1 DAY),
            '%Y-%m-%d'
          )
        END AS authorized_to_exclusive
     FROM apartment_assignments
     WHERE apartment_id = ?
       AND user_id = ?
       AND assignment_type IN ('OWNER', 'TENANT')
       AND cancelled_at IS NULL
       AND start_date <= UTC_DATE()
       AND (
         end_date IS NULL
         OR end_date >= UTC_DATE()
       )
     ORDER BY start_date ASC, id ASC
     LIMIT 1`,
    [
      apartmentId,
      userId,
    ]
  );
  return rows[0] ?? null;
}
export async function requireStatementAccess(connection: PoolConnection,buildingId: string,apartmentId: string,userId: string): Promise<StatementAccess> {
  requirePathId(buildingId, "Building");
  requirePathId(apartmentId, "Apartment");
  const access = await loadFinancialAccess(connection,buildingId,userId);
  const belongsToBuilding = await apartmentBelongsToBuilding(connection,buildingId,apartmentId);
  if (!belongsToBuilding) {
    throw forbidden("You do not have access to this apartment.");
  }
  if (access.permissions.canViewAllStatements) {
    return {
      userId: access.userId,
      buildingId,
      apartmentId,
      accessType: "MANAGEMENT",
      authorizedFrom: null,
      authorizedToExclusive: null,
    };
  }
  if (!access.permissions.canViewOwnStatements) {
    throw forbidden("You do not have permission to view apartment statements.");
  }
  const assignment = await getCurrentAssignment(connection,apartmentId,access.userId);
  if (!assignment) {
    throw forbidden("You are not currently assigned to this apartment.");
  }
  return {
    userId: access.userId,
    buildingId,
    apartmentId,
    accessType: "RESIDENT",
    authorizedFrom: assignment.authorized_from,
    authorizedToExclusive: assignment.authorized_to_exclusive,
  };
}
export async function listAuthorizedResidentApartments(connection: PoolConnection,buildingId: string,userId: string): Promise<ResidentApartment[]> {
  requirePathId(buildingId, "Building");
  const access = await loadFinancialAccess(connection,buildingId,userId);
  if (!access.permissions.canViewOwnStatements) {
    throw forbidden("You do not have resident access to this building.");
  }
  const [rows] = await connection.execute<
    (RowDataPacket & {
      apartment_id: string;
      apartment_number: string;
      floor: string | null;
    })[]>(
    `SELECT DISTINCT
        CAST(a.id AS CHAR) AS apartment_id,
        a.apartment_number,
        CAST(a.floor_number AS CHAR) AS floor
     FROM apartments a
     INNER JOIN apartment_assignments aa
       ON aa.apartment_id = a.id
     WHERE a.building_id = ?
       AND aa.user_id = ?
       AND assignment_type IN ('OWNER', 'TENANT')
       AND cancelled_at IS NULL
       AND start_date <= UTC_DATE()
       AND (
         aa.end_date IS NULL
         OR aa.end_date >= UTC_DATE()
       )
     ORDER BY a.apartment_number`,
    [
      buildingId,
      access.userId,
    ]
  );
  return rows.map((row) => ({
    apartmentId: row.apartment_id,
    apartmentNumber: row.apartment_number,
    floor: row.floor,
  }));
}