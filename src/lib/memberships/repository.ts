import "server-only";

import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";

import { HttpError } from "@/lib/http";

import {
  MEMBERSHIP_ROLES,
  type BuildingMember,
  type MembershipRole,
  type MembershipStatus,
  type RegisteredUser,
} from "./types";

interface MemberRow extends RowDataPacket {
  membership_id: string;
  building_id: string;
  user_id: string;
  name: string;
  email: string;
  is_user_active: number;
  status: MembershipStatus;
  joined_at: string;
  deactivated_at: string | null;
  role_code: string | null;
}

const SELECT_MEMBERS = `
  SELECT
    CAST(m.id AS CHAR) AS membership_id,
    CAST(m.building_id AS CHAR) AS building_id,
    CAST(m.user_id AS CHAR) AS user_id,
    u.name,
    u.email,
    u.is_active AS is_user_active,
    m.status,
    DATE_FORMAT(
      m.joined_at,
      '%Y-%m-%d %H:%i:%s'
    ) AS joined_at,
    DATE_FORMAT(
      m.deactivated_at,
      '%Y-%m-%d %H:%i:%s'
    ) AS deactivated_at,
    r.code AS role_code
  FROM building_memberships m
  INNER JOIN users u
    ON u.id = m.user_id
  LEFT JOIN membership_roles mr
    ON mr.membership_id = m.id
  LEFT JOIN roles r
    ON r.id = mr.role_id
`;

function mapMembers(
  rows: MemberRow[]
): BuildingMember[] {
  const members = new Map<string, BuildingMember>();

  for (const row of rows) {
    let member = members.get(row.membership_id);

    if (!member) {
      member = {
        membershipId: row.membership_id,
        buildingId: row.building_id,
        userId: row.user_id,
        name: row.name,
        email: row.email,
        isUserActive: Number(row.is_user_active) === 1,
        status: row.status,
        roles: [],
        joinedAt: row.joined_at,
        deactivatedAt: row.deactivated_at,
      };

      members.set(row.membership_id, member);
    }

    if (
      row.role_code &&
      MEMBERSHIP_ROLES.includes(
        row.role_code as MembershipRole
      )
    ) {
      const role = row.role_code as MembershipRole;

      if (!member.roles.includes(role)) {
        member.roles.push(role);
      }
    }
  }

  return Array.from(members.values()).map((member) => ({
    ...member,
    roles: MEMBERSHIP_ROLES.filter((role) =>
      member.roles.includes(role)
    ),
  }));
}

export async function lockMembershipBuilding(
  connection: PoolConnection,
  buildingId: string
): Promise<void> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT id
     FROM buildings
     WHERE id = ?
       AND is_active = 1
     FOR UPDATE`,
    [buildingId]
  );

  if (rows.length === 0) {
    throw new HttpError(
      403,
      "You do not have access to this building.",
      "FORBIDDEN"
    );
  }
}

export async function listBuildingMembers(
  connection: PoolConnection,
  buildingId: string
): Promise<BuildingMember[]> {
  const [rows] = await connection.execute<MemberRow[]>(
    `${SELECT_MEMBERS}
     WHERE m.building_id = ?
     ORDER BY
       m.status ASC,
       u.name ASC,
       m.id ASC,
       r.code ASC`,
    [buildingId]
  );

  return mapMembers(rows);
}

export async function getBuildingMember(
  connection: PoolConnection,
  buildingId: string,
  membershipId: string
): Promise<BuildingMember | null> {
  const [rows] = await connection.execute<MemberRow[]>(
    `${SELECT_MEMBERS}
     WHERE m.building_id = ?
       AND m.id = ?`,
    [buildingId, membershipId]
  );

  return mapMembers(rows)[0] ?? null;
}

export async function findRegisteredUserByEmail(
  connection: PoolConnection,
  email: string
): Promise<RegisteredUser | null> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT
       CAST(id AS CHAR) AS id,
       name,
       email,
       is_active
     FROM users
     WHERE email = ?
     LIMIT 1
     FOR UPDATE`,
    [email]
  );

  const row = rows[0];

  if (!row) {
    return null;
  }

  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    isActive: Number(row.is_active) === 1,
  };
}

export async function findMembershipByUser(
  connection: PoolConnection,
  buildingId: string,
  userId: string
): Promise<BuildingMember | null> {
  const [rows] = await connection.execute<MemberRow[]>(
    `${SELECT_MEMBERS}
     WHERE m.building_id = ?
       AND m.user_id = ?`,
    [buildingId, userId]
  );

  return mapMembers(rows)[0] ?? null;
}

export async function insertBuildingMember(
  connection: PoolConnection,
  buildingId: string,
  userId: string
): Promise<string> {
  await connection.execute<ResultSetHeader>(
    `INSERT INTO building_memberships (
       building_id,
       user_id,
       status
     ) VALUES (?, ?, 'ACTIVE')`,
    [buildingId, userId]
  );

  const [rows] = await connection.query<
    (RowDataPacket & { id: string })[]
  >(
    `SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id`
  );

  return rows[0].id;
}

export async function replaceMembershipRoles(
  connection: PoolConnection,
  buildingId: string,
  membershipId: string,
  roles: MembershipRole[]
): Promise<void> {
  if (roles.length === 0) {
    throw new HttpError(
      400,
      "At least one building role is required.",
      "VALIDATION_ERROR"
    );
  }

  const member = await getBuildingMember(
    connection,
    buildingId,
    membershipId
  );

  if (!member) {
    throw new HttpError(
      404,
      "Building member not found.",
      "NOT_FOUND"
    );
  }

  const placeholders = roles.map(() => "?").join(", ");

  const [roleRows] = await connection.execute<
    (RowDataPacket & {
      id: string;
      code: string;
    })[]
  >(
    `SELECT
       CAST(id AS CHAR) AS id,
       code
     FROM roles
     WHERE code IN (${placeholders})`,
    roles
  );

  if (roleRows.length !== roles.length) {
    throw new HttpError(
      500,
      "Building roles are not configured correctly.",
      "ROLE_CONFIGURATION_ERROR"
    );
  }

  await connection.execute(
    `DELETE mr
     FROM membership_roles mr
     INNER JOIN building_memberships m
       ON m.id = mr.membership_id
     WHERE m.id = ?
       AND m.building_id = ?`,
    [membershipId, buildingId]
  );

  for (const role of roleRows) {
    await connection.execute(
      `INSERT INTO membership_roles (
         membership_id,
         role_id
       ) VALUES (?, ?)`,
      [membershipId, role.id]
    );
  }
}

export async function updateMembershipStatus(
  connection: PoolConnection,
  buildingId: string,
  membershipId: string,
  status: MembershipStatus
): Promise<void> {
  await connection.execute<ResultSetHeader>(
    `UPDATE building_memberships
     SET
       status = ?,
       deactivated_at = CASE
         WHEN ? = 'INACTIVE'
           THEN UTC_TIMESTAMP(3)
         ELSE NULL
       END
     WHERE id = ?
       AND building_id = ?`,
    [
      status,
      status,
      membershipId,
      buildingId,
    ]
  );
}

export async function countActiveBuildingAdmins(
  connection: PoolConnection,
  buildingId: string
): Promise<number> {
  const [rows] = await connection.execute<
    (RowDataPacket & { total: number })[]
  >(
    `SELECT COUNT(DISTINCT m.id) AS total
     FROM building_memberships m
     INNER JOIN users u
       ON u.id = m.user_id
       AND u.is_active = 1
     INNER JOIN membership_roles mr
       ON mr.membership_id = m.id
     INNER JOIN roles r
       ON r.id = mr.role_id
       AND r.code = 'BUILDING_ADMIN'
     WHERE m.building_id = ?
       AND m.status = 'ACTIVE'`,
    [buildingId]
  );

  return Number(rows[0].total);
}

export async function hasCurrentOrFutureAssignments(
  connection: PoolConnection,
  buildingId: string,
  userId: string
): Promise<boolean> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT aa.id
     FROM apartment_assignments aa
     INNER JOIN apartments a
       ON a.id = aa.apartment_id
     WHERE a.building_id = ?
       AND aa.user_id = ?
       AND aa.cancelled_at IS NULL
       AND (
         aa.end_date IS NULL
         OR aa.end_date >= UTC_DATE()
       )
     LIMIT 1`,
    [buildingId, userId]
  );

  return rows.length > 0;
}