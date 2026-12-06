import "server-only";
import type {PoolConnection,ResultSetHeader,RowDataPacket} from "mysql2/promise";
import pool from "@/lib/db";
import type {BuildingRequest,CreateBuildingRequestInput} from "./types";
import type {AdminBuildingRequest, BuildingRequestFilter} from "./types";
import type { MyBuilding } from "./types"; 

interface BuildingRequestRow
  extends RowDataPacket, BuildingRequest {}
export async function createBuildingRequest(
  connection: PoolConnection,
  userId: string,
  input: CreateBuildingRequestInput,
  previousRequestId: string | null = null
): Promise<string> {
  await connection.execute<ResultSetHeader>(
    `INSERT INTO building_requests (
        requested_by,
        name,
        city,
        area,
        street,
        building_number,
        number_of_floors,
        description,
        previous_request_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      input.name,
      input.city,
      input.area,
      input.street,
      input.building_number ?? null,
      input.number_of_floors ?? null,
      input.description ?? null,
      previousRequestId,
    ]
  );
  const [rows] = await connection.query<
    (RowDataPacket & { id: string })[]>("SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id");
  return rows[0].id;
}
export async function getUserBuildingRequests(
  userId: string
): Promise<BuildingRequest[]> {
  const [rows] = await pool.execute<BuildingRequestRow[]>(
    `SELECT *
     FROM building_requests
     WHERE requested_by = ?
     ORDER BY created_at DESC, id DESC`,
    [userId]
  );
  return rows;
}
export async function getUserBuildingRequestById(
  requestId: string,
  userId: string
): Promise<BuildingRequest | null> {
  const [rows] = await pool.execute<BuildingRequestRow[]>(
    `SELECT *
     FROM building_requests
     WHERE id = ?
       AND requested_by = ?
     LIMIT 1`,
    [requestId, userId]
  );
  return rows[0] ?? null;
}
export async function getBuildingRequestForUpdate(
  connection: PoolConnection,
  requestId: string
): Promise<BuildingRequest | null> {
  const [rows] =
    await connection.execute<BuildingRequestRow[]>(
      `SELECT *
       FROM building_requests
       WHERE id = ?
       FOR UPDATE`,
      [requestId]
    );
  return rows[0] ?? null;
}
interface AdminBuildingRequestRow extends RowDataPacket, AdminBuildingRequest {}
export async function getAllBuildingRequests(status: BuildingRequestFilter = "ALL"): Promise<AdminBuildingRequest[]> {
  const params: string[] = [];
  let sql = `
    SELECT
      br.*,
      u.name AS requester_name,
      u.email AS requester_email
    FROM building_requests br
    INNER JOIN users u
      ON u.id = br.requested_by
  `;
  if (status !== "ALL") {
    sql += " WHERE br.status = ?";
    params.push(status);
  }
  sql += " ORDER BY br.created_at DESC, br.id DESC";
  const [rows] = await pool.execute<AdminBuildingRequestRow[]>(sql, params);
  return rows;
}
export async function getAdminBuildingRequestById(requestId: string): Promise<AdminBuildingRequest | null> {
  const [rows] = await pool.execute<AdminBuildingRequestRow[]>(
      `SELECT
          br.*,
          u.name AS requester_name,
          u.email AS requester_email
       FROM building_requests br
       INNER JOIN users u
         ON u.id = br.requested_by
       WHERE br.id = ?
       LIMIT 1`,
      [requestId]
    );
  return rows[0] ?? null;
}
export async function rejectBuildingRequest(connection: PoolConnection, requestId: string, adminId: string, rejectionReason: string): Promise<boolean> {
  const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE building_requests
       SET
         status = 'REJECTED',
         reviewed_by = ?,
         reviewed_at = CURRENT_TIMESTAMP(3),
         rejection_reason = ?
       WHERE id = ?
         AND status = 'PENDING'`,
      [
        adminId,
        rejectionReason,
        requestId,
      ]
    );

  return result.affectedRows === 1;
}
export async function hasResubmittedRequest(connection: PoolConnection,previousRequestId: string): Promise<boolean> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT id
     FROM building_requests
     WHERE previous_request_id = ?
     LIMIT 1
     FOR UPDATE`,
    [previousRequestId]
  );
  return rows.length > 0;
}
export async function createApprovedBuilding(connection: PoolConnection, request: BuildingRequest): Promise<string> {
  const address = [request.city, request.area, request.street, request.building_number,].filter(Boolean).join(", ");
  await connection.execute(
    `INSERT INTO buildings (
        name,
        city,
        area,
        street,
        building_number,
        number_of_floors,
        description,
        address
     ) VALUES (?, ?, ?, ?, ?, ?, ?, LEFT(?, 500))`,
    [
      request.name,
      request.city,
      request.area,
      request.street,
      request.building_number,
      request.number_of_floors,
      request.description,
      address,
    ]
  );
  const [rows] = await connection.query<(RowDataPacket & { id: string })[]>(
    "SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id"
  );
  return rows[0].id;
}
export async function createBuildingMembership(connection: PoolConnection, buildingId: string, userId: string): Promise<string> {
  await connection.execute(
    `INSERT INTO building_memberships (
        building_id,
        user_id,
        status
     ) VALUES (?, ?, 'ACTIVE')`,
    [buildingId, userId]
  );
  const [rows] = await connection.query<(RowDataPacket & { id: string })[]>(
    "SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id"
  );
  return rows[0].id;
}
export async function assignBuildingAdminRole(connection: PoolConnection, membershipId: string): Promise<void> {
  const [roles] = await connection.execute<(RowDataPacket & { id: string })[]>(
    `SELECT id
     FROM roles
     WHERE code = 'BUILDING_ADMIN'
     LIMIT 1`
  );

  if (!roles[0]) {
    throw new Error("BUILDING_ADMIN role not found");
  }

  await connection.execute(
    `INSERT INTO membership_roles (
        membership_id,
        role_id
     ) VALUES (?, ?)`,
    [membershipId, roles[0].id]
  );
}
export async function markRequestAsApproved(connection: PoolConnection, requestId: string, adminId: string, buildingId: string): Promise<boolean> {
  const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE building_requests
       SET
         status = 'APPROVED',
         reviewed_by = ?,
         reviewed_at = CURRENT_TIMESTAMP(3),
         approved_building_id = ?,
         rejection_reason = NULL
       WHERE id = ?
         AND status = 'PENDING'`,
      [adminId, buildingId, requestId]
    );
  return result.affectedRows === 1;
}
interface MyBuildingRow extends RowDataPacket {
  building_id: string;
  name: string;
  city: string;
  area: string;
  street: string;
  building_number: string | null;
  address: string;
  number_of_floors: number | null;
  description: string | null;
  currency_code: string;
  is_active: number;
  membership_id: string;
  joined_at: Date;
  role_id: string | null;
  role_code: string | null;
  role_name: string | null;
}
export async function getMyBuildings(userId: string): Promise<MyBuilding[]> {
  const [rows] = await pool.execute<MyBuildingRow[]>(
    `SELECT
        b.id AS building_id,
        b.name,
        b.city,
        b.area,
        b.street,
        b.building_number,
        b.address,
        b.number_of_floors,
        b.description,
        b.currency_code,
        b.is_active,
        bm.id AS membership_id,
        bm.joined_at,
        r.id AS role_id,
        r.code AS role_code,
        r.name AS role_name
     FROM building_memberships bm
     INNER JOIN buildings b
       ON b.id = bm.building_id
     INNER JOIN users u
       ON u.id = bm.user_id
     LEFT JOIN membership_roles mr
       ON mr.membership_id = bm.id
     LEFT JOIN roles r
       ON r.id = mr.role_id
     WHERE bm.user_id = ?
       AND bm.status = 'ACTIVE'
       AND b.is_active = 1
       AND u.is_active = 1
     ORDER BY bm.joined_at DESC, b.id DESC, r.id ASC`,
    [userId]
  );
  const buildings = new Map<string, MyBuilding>();
  for (const row of rows) {
    let building = buildings.get(row.building_id);
    if (!building) {
      building = {
        id: row.building_id,
        name: row.name,
        city: row.city,
        area: row.area,
        street: row.street,
        building_number: row.building_number,
        address: row.address,
        number_of_floors: row.number_of_floors,
        description: row.description,
        currency_code: row.currency_code,
        is_active: Boolean(row.is_active),
        membership: {
          id: row.membership_id,
          status: "ACTIVE",
          joined_at: row.joined_at,
          roles: [],
        },
      };
      buildings.set(row.building_id, building);
    }
    if (row.role_id !== null && row.role_code !== null && row.role_name !== null) {
      building.membership.roles.push({
        id: row.role_id,
        code: row.role_code,
        name: row.role_name,
      });
    }
  }
  return Array.from(buildings.values());
}