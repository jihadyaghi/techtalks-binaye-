// Database operations for apartment owner/tenant assignments.
import "server-only";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { ApiError } from "./errors";
import { periodsOverlap, type AssignmentType, type NewAssignmentInput } from "./validation";

export type Assignment = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  type: AssignmentType;
  startDate: string;
  endDate: string | null;
  notes: string | null;
  status: "CURRENT" | "UPCOMING" | "PAST";
  createdByName: string;
  endedByName: string | null;
  createdAt: string;
};

const SELECT_ASSIGNMENTS = `
  SELECT aa.id, aa.user_id, u.name AS user_name, u.email AS user_email,
         aa.assignment_type,
         DATE_FORMAT(aa.start_date, '%Y-%m-%d') AS start_date,
         DATE_FORMAT(aa.end_date,   '%Y-%m-%d') AS end_date,
         aa.notes,
         CASE
           WHEN aa.end_date IS NOT NULL AND aa.end_date < CURDATE() THEN 'PAST'
           WHEN aa.start_date > CURDATE() THEN 'UPCOMING'
           ELSE 'CURRENT'
         END AS status,
         cb.name AS created_by_name, eb.name AS ended_by_name,
         DATE_FORMAT(aa.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at
    FROM apartment_assignments aa
    JOIN users u  ON u.id  = aa.user_id
    JOIN users cb ON cb.id = aa.created_by
    LEFT JOIN users eb ON eb.id = aa.ended_by`;

function toAssignment(r: RowDataPacket): Assignment {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    userName: r.user_name,
    userEmail: r.user_email,
    type: r.assignment_type,
    startDate: r.start_date,
    endDate: r.end_date,
    notes: r.notes,
    status: r.status,
    createdByName: r.created_by_name,
    endedByName: r.ended_by_name,
    createdAt: r.created_at,
  };
}

/** All assignments of an apartment (current, upcoming and history), newest first. */
export async function listAssignments(apartmentId: string): Promise<Assignment[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `${SELECT_ASSIGNMENTS}
      WHERE aa.apartment_id = ?
      ORDER BY aa.start_date DESC, aa.id DESC`,
    [apartmentId],
  );
  return rows.map(toAssignment);
}

async function getAssignment(conn: PoolConnection, id: string): Promise<Assignment> {
  const [rows] = await conn.query<RowDataPacket[]>(`${SELECT_ASSIGNMENTS} WHERE aa.id = ?`, [id]);
  return toAssignment(rows[0]);
}

/** People who can be assigned: ACTIVE, active-account members of the building. */
export async function listAssignableUsers(buildingId: string) {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT u.id, u.name, u.email
       FROM building_memberships m
       JOIN users u ON u.id = m.user_id
      WHERE m.building_id = ? AND m.status = 'ACTIVE' AND u.is_active = 1
      ORDER BY u.name`,
    [buildingId],
  );
  return rows.map((r) => ({ id: String(r.id), name: r.name as string, email: r.email as string }));
}

/** Runs `fn` in a transaction that locks the apartment row, so two admins can't create overlapping tenants at once. */
async function withApartmentLock<T>(apartmentId: string, fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("SELECT id FROM apartments WHERE id = ? FOR UPDATE", [apartmentId]);
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

type PeriodRow = { id: string; userId: string; startDate: string; endDate: string | null };

async function loadPeriods(conn: PoolConnection, apartmentId: string, type: AssignmentType): Promise<PeriodRow[]> {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT id, user_id,
            DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
            DATE_FORMAT(end_date,   '%Y-%m-%d') AS end_date
       FROM apartment_assignments
      WHERE apartment_id = ? AND assignment_type = ?`,
    [apartmentId, type],
  );
  return rows.map((r) => ({ id: String(r.id), userId: String(r.user_id), startDate: r.start_date, endDate: r.end_date }));
}

function describePeriod(p: { startDate: string; endDate: string | null }) {
  return p.endDate ? `${p.startDate} to ${p.endDate}` : `${p.startDate} with no end date`;
}

export async function createAssignment(
  apartmentId: string,
  buildingId: string,
  input: NewAssignmentInput,
  actorId: string,
): Promise<Assignment> {
  return withApartmentLock(apartmentId, async (conn) => {
    // The person must be an active member of this building.
    const [members] = await conn.query<RowDataPacket[]>(
      `SELECT 1 FROM building_memberships m JOIN users u ON u.id = m.user_id
        WHERE m.building_id = ? AND m.user_id = ? AND m.status = 'ACTIVE' AND u.is_active = 1`,
      [buildingId, input.userId],
    );
    if (members.length === 0) {
      throw new ApiError(422, "This person isn't an active member of the building.", {
        userId: "Choose an active member of this building.",
      });
    }

    const existing = await loadPeriods(conn, apartmentId, input.type);

    if (input.type === "TENANT") {
      // Only one tenant per day: no overlap with ANY tenant period.
      const clash = existing.find((p) => periodsOverlap(p.startDate, p.endDate, input.startDate, input.endDate));
      if (clash) {
        throw new ApiError(409, `This apartment already has a tenant from ${describePeriod(clash)}.`, {
          startDate: "These dates overlap with another tenant.",
        });
      }
    } else {
      // Many owners are allowed, but the same person can't be owner twice for the same days.
      const clash = existing.find(
        (p) => p.userId === input.userId && periodsOverlap(p.startDate, p.endDate, input.startDate, input.endDate),
      );
      if (clash) {
        throw new ApiError(409, `This person is already an owner from ${describePeriod(clash)}.`, {
          userId: "Already an owner for these dates.",
        });
      }
    }

    const [result] = await conn.query<ResultSetHeader>(
      `INSERT INTO apartment_assignments
         (apartment_id, user_id, assignment_type, start_date, end_date, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [apartmentId, input.userId, input.type, input.startDate, input.endDate, input.notes, actorId],
    );
    return getAssignment(conn, String(result.insertId));
  });
}

/** End an assignment by setting its last day. Nothing is deleted, so history is kept. */
export async function endAssignment(
  apartmentId: string,
  assignmentId: string,
  endDate: string,
  actorId: string,
): Promise<Assignment> {
  return withApartmentLock(apartmentId, async (conn) => {
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT id, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
              DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date
         FROM apartment_assignments
        WHERE id = ? AND apartment_id = ?`,
      [assignmentId, apartmentId],
    );
    if (rows.length === 0) throw new ApiError(404, "Assignment not found.");
    const row = rows[0];

    if (row.end_date !== null) {
      throw new ApiError(409, `This assignment already ended on ${row.end_date}.`);
    }
    if (endDate < row.start_date) {
      throw new ApiError(422, "End date can't be before the start date.", {
        endDate: `Pick ${row.start_date} or later.`,
      });
    }

    // Shortening a period can never create an overlap, so no extra checks are needed.
    await conn.query(
      `UPDATE apartment_assignments
          SET end_date = ?, ended_by = ?, ended_at = CURRENT_TIMESTAMP(3)
        WHERE id = ?`,
      [endDate, actorId, assignmentId],
    );
    return getAssignment(conn, assignmentId);
  });
}
