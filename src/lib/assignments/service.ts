// Database operations for apartment owner/tenant assignments.

import "server-only";

import type {
  PoolConnection,
  RowDataPacket,
} from "mysql2/promise";

import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { loadRoleCodes } from "@/lib/payments/permissions";

import { ApiError } from "./errors";

import {
  periodsOverlap,
  type AssignmentType,
  type NewAssignmentInput,
} from "./validation";

// ======================================================
// TYPES
// ======================================================

export type Assignment = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;

  type: AssignmentType;

  startDate: string;
  endDate: string | null;
  notes: string | null;

  status:
    | "CURRENT"
    | "UPCOMING"
    | "PAST"
    | "CANCELLED";

  createdByName: string;
  endedByName: string | null;

  cancelledByName: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;

  createdAt: string;
};

type PeriodRow = {
  id: string;
  userId: string;
  startDate: string;
  endDate: string | null;
};

// ======================================================
// SHARED SQL
// ======================================================

const SELECT_ASSIGNMENTS = `
  SELECT
    CAST(aa.id AS CHAR) AS id,
    CAST(aa.user_id AS CHAR) AS user_id,

    u.name AS user_name,
    u.email AS user_email,

    aa.assignment_type,

    DATE_FORMAT(
      aa.start_date,
      '%Y-%m-%d'
    ) AS start_date,

    DATE_FORMAT(
      aa.end_date,
      '%Y-%m-%d'
    ) AS end_date,

    aa.notes,

    CASE
      WHEN aa.cancelled_at IS NOT NULL
        THEN 'CANCELLED'

      WHEN aa.end_date IS NOT NULL
        AND aa.end_date < UTC_DATE()
        THEN 'PAST'

      WHEN aa.start_date > UTC_DATE()
        THEN 'UPCOMING'

      ELSE 'CURRENT'
    END AS status,

    cb.name AS created_by_name,
    eb.name AS ended_by_name,
    xb.name AS cancelled_by_name,

    DATE_FORMAT(
      aa.cancelled_at,
      '%Y-%m-%dT%H:%i:%sZ'
    ) AS cancelled_at,

    aa.cancellation_reason,

    DATE_FORMAT(
      aa.created_at,
      '%Y-%m-%dT%H:%i:%sZ'
    ) AS created_at

  FROM apartment_assignments aa

  INNER JOIN users u
    ON u.id = aa.user_id

  INNER JOIN users cb
    ON cb.id = aa.created_by

  LEFT JOIN users eb
    ON eb.id = aa.ended_by

  LEFT JOIN users xb
    ON xb.id = aa.cancelled_by
`;

// ======================================================
// MAPPERS
// ======================================================

function toAssignment(
  row: RowDataPacket
): Assignment {
  return {
    id: String(row.id),
    userId: String(row.user_id),

    userName: row.user_name,
    userEmail: row.user_email,

    type: row.assignment_type,

    startDate: row.start_date,
    endDate: row.end_date,

    notes: row.notes,
    status: row.status,

    createdByName: row.created_by_name,
    endedByName: row.ended_by_name,

    cancelledByName: row.cancelled_by_name,
    cancelledAt: row.cancelled_at,
    cancellationReason: row.cancellation_reason,

    createdAt: row.created_at,
  };
}

// ======================================================
// READ OPERATIONS
// ======================================================

/**
 * Return all apartment assignments, including
 * current, upcoming, past and cancelled assignments.
 */
export async function listAssignments(
  apartmentId: string
): Promise<Assignment[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `${SELECT_ASSIGNMENTS}
     WHERE aa.apartment_id = ?
     ORDER BY aa.start_date DESC, aa.id DESC`,
    [apartmentId]
  );

  return rows.map(toAssignment);
}

/**
 * Return a single assignment using an existing connection.
 */
async function getAssignment(
  conn: PoolConnection,
  id: string
): Promise<Assignment> {
  const [rows] = await conn.query<RowDataPacket[]>(
    `${SELECT_ASSIGNMENTS}
     WHERE aa.id = ?
     LIMIT 1`,
    [id]
  );

  if (rows.length === 0) {
    throw new ApiError(
      404,
      "Assignment not found."
    );
  }

  return toAssignment(rows[0]);
}

/**
 * Return active building members with the RESIDENT role.
 *
 * The user account and building membership must
 * both be active.
 */
export async function listAssignableUsers(
  buildingId: string
) {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       CAST(u.id AS CHAR) AS id,
       u.name,
       u.email

     FROM building_memberships m

     INNER JOIN users u
       ON u.id = m.user_id

     WHERE m.building_id = ?
       AND m.status = 'ACTIVE'
       AND u.is_active = 1

       AND EXISTS (
         SELECT 1

         FROM membership_roles mr

         INNER JOIN roles r
           ON r.id = mr.role_id

         WHERE mr.membership_id = m.id
           AND r.code = 'RESIDENT'
       )

     ORDER BY u.name, u.id`,
    [buildingId]
  );

  return rows.map((row) => ({
    id: String(row.id),
    name: row.name as string,
    email: row.email as string,
  }));
}

// ======================================================
// TRANSACTION & AUTHORIZATION
// ======================================================

/**
 * Serialize assignment and membership mutations
 * within the same building.
 *
 * Lock order:
 * 1. Building
 * 2. Authorization
 * 3. Apartment
 *
 * Authorization is checked again after acquiring
 * the building lock.
 */
async function withApartmentLock<T>(
  apartmentId: string,
  actorId: string,
  fn: (
    conn: PoolConnection,
    buildingId: string
  ) => Promise<T>,
  expectedBuildingId?: string
): Promise<T> {
  const conn = await pool.getConnection();

  try {
    await conn.query(
      "SET TRANSACTION ISOLATION LEVEL READ COMMITTED"
    );

    await conn.beginTransaction();

    // Resolve the building without locking
    // the apartment yet.

    const [apartments] =
      await conn.query<RowDataPacket[]>(
        `SELECT
           CAST(building_id AS CHAR) AS building_id

         FROM apartments

         WHERE id = ?

         LIMIT 1`,
        [apartmentId]
      );

    if (apartments.length === 0) {
      throw new ApiError(
        404,
        "Apartment not found."
      );
    }

    const buildingId = String(
      apartments[0].building_id
    );

    if (
      expectedBuildingId !== undefined &&
      expectedBuildingId !== buildingId
    ) {
      throw new ApiError(
        404,
        "Apartment not found."
      );
    }

    // Reject unauthorized actors before
    // acquiring the building lock.

    const initialRoles = await loadRoleCodes(
      conn,
      actorId,
      buildingId
    );

    if (!initialRoles.has("BUILDING_ADMIN")) {
      throw new ApiError(
        403,
        "Only building administrators can change owners and tenants."
      );
    }

    // Lock the same building row used by
    // the Membership Service.

    const [buildings] =
      await conn.query<RowDataPacket[]>(
        `SELECT id

         FROM buildings

         WHERE id = ?
           AND is_active = 1

         FOR UPDATE`,
        [buildingId]
      );

    if (buildings.length === 0) {
      throw new ApiError(
        403,
        "You don't have access to this building."
      );
    }

    // Recheck authorization inside the transaction.

    const roles = await loadRoleCodes(
      conn,
      actorId,
      buildingId,
      true
    );

    if (!roles.has("BUILDING_ADMIN")) {
      throw new ApiError(
        403,
        "Only building administrators can change owners and tenants."
      );
    }

    // Lock the apartment after locking its building.

    const [lockedApartments] =
      await conn.query<RowDataPacket[]>(
        `SELECT id

         FROM apartments

         WHERE id = ?
           AND building_id = ?

         FOR UPDATE`,
        [apartmentId, buildingId]
      );

    if (lockedApartments.length === 0) {
      throw new ApiError(
        404,
        "Apartment not found."
      );
    }

    const result = await fn(
      conn,
      buildingId
    );

    await conn.commit();

    return result;
  } catch (error) {
    await conn.rollback();

    throw error;
  } finally {
    conn.release();
  }
}

// ======================================================
// OVERLAP VALIDATION
// ======================================================

/**
 * Load existing assignment periods.
 *
 * Cancelled assignments are excluded because
 * they must not block replacement assignments.
 */
async function loadPeriods(
  conn: PoolConnection,
  apartmentId: string,
  type: AssignmentType
): Promise<PeriodRow[]> {
  const [rows] =
    await conn.query<RowDataPacket[]>(
      `SELECT
         CAST(id AS CHAR) AS id,
         CAST(user_id AS CHAR) AS user_id,

         DATE_FORMAT(
           start_date,
           '%Y-%m-%d'
         ) AS start_date,

         DATE_FORMAT(
           end_date,
           '%Y-%m-%d'
         ) AS end_date

       FROM apartment_assignments

       WHERE apartment_id = ?
         AND assignment_type = ?
         AND cancelled_at IS NULL`,
      [apartmentId, type]
    );

  return rows.map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    startDate: row.start_date,
    endDate: row.end_date,
  }));
}

function describePeriod(period: {
  startDate: string;
  endDate: string | null;
}) {
  return period.endDate
    ? `${period.startDate} to ${period.endDate}`
    : `${period.startDate} with no end date`;
}

// ======================================================
// CREATE ASSIGNMENT
// ======================================================

/**
 * Create a new owner or tenant assignment.
 *
 * Rules:
 * - The actor must be a building administrator.
 * - The selected user must be an active resident.
 * - Tenant periods cannot overlap.
 * - The same owner cannot have overlapping periods.
 * - Multiple different owners are allowed.
 * - Cancelled assignments do not block creation.
 */
export async function createAssignment(
  apartmentId: string,
  buildingId: string,
  input: NewAssignmentInput,
  actorId: string
): Promise<Assignment> {
  return withApartmentLock(
    apartmentId,
    actorId,
    async (conn, lockedBuildingId) => {
      // Verify the selected user's membership
      // and Resident role inside the transaction.

      const residentRoles = await loadRoleCodes(
        conn,
        input.userId,
        lockedBuildingId,
        true
      );

      if (!residentRoles.has("RESIDENT")) {
        throw new ApiError(
          422,
          "This person is not an active resident of the building.",
          {
            userId:
              "Choose an active building member with the Resident role.",
          }
        );
      }

      const existing = await loadPeriods(
        conn,
        apartmentId,
        input.type
      );

      // Only one tenant is allowed for any given day.

      if (input.type === "TENANT") {
        const clash = existing.find((period) =>
          periodsOverlap(
            period.startDate,
            period.endDate,
            input.startDate,
            input.endDate
          )
        );

        if (clash) {
          throw new ApiError(
            409,
            `This apartment already has a tenant from ${describePeriod(clash)}.`,
            {
              startDate:
                "These dates overlap with another tenant.",
            }
          );
        }
      } else {
        // Multiple owners are allowed, but the same
        // owner cannot have overlapping assignments.

        const clash = existing.find(
          (period) =>
            period.userId === input.userId &&
            periodsOverlap(
              period.startDate,
              period.endDate,
              input.startDate,
              input.endDate
            )
        );

        if (clash) {
          throw new ApiError(
            409,
            `This person is already an owner from ${describePeriod(clash)}.`,
            {
              userId:
                "Already an owner for these dates.",
            }
          );
        }
      }

      // Insert the assignment.

      await conn.query(
        `INSERT INTO apartment_assignments (
           apartment_id,
           user_id,
           assignment_type,
           start_date,
           end_date,
           notes,
           created_by
         )
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          apartmentId,
          input.userId,
          input.type,
          input.startDate,
          input.endDate,
          input.notes,
          actorId,
        ]
      );

      // Read the generated ID as a string to avoid
      // losing precision for BIGINT identifiers.

      const [inserted] =
        await conn.query<RowDataPacket[]>(
          `SELECT
             CAST(LAST_INSERT_ID() AS CHAR) AS id`
        );

      const assignmentId = String(
        inserted[0].id
      );

      // Record the creation in the same transaction.

      await createAuditLog(conn, {
        actorUserId: actorId,
        buildingId: lockedBuildingId,

        action: "APARTMENT_ASSIGNMENT_CREATED",

        entityType: "APARTMENT_ASSIGNMENT",
        entityId: assignmentId,

        metadata: {
          apartmentId,
          userId: input.userId,
          assignmentType: input.type,
          startDate: input.startDate,
          endDate: input.endDate,
        },
      });

      return getAssignment(
        conn,
        assignmentId
      );
    },
    buildingId
  );
}

// ======================================================
// END ASSIGNMENT
// ======================================================

/**
 * End or shorten an existing assignment.
 *
 * Rules:
 * - Historical assignments cannot be modified.
 * - Cancelled assignments cannot be modified.
 * - Upcoming assignments must be cancelled.
 * - The end date cannot be before the start date.
 * - An existing end date can be shortened, not extended.
 * - Repeating an unchanged valid request does not
 *   create another audit log.
 *
 * The end date is inclusive.
 */
export async function endAssignment(
  apartmentId: string,
  assignmentId: string,
  endDate: string,
  actorId: string
): Promise<Assignment> {
  return withApartmentLock(
    apartmentId,
    actorId,
    async (conn, buildingId) => {
      const [rows] =
        await conn.query<RowDataPacket[]>(
          `SELECT
             CAST(id AS CHAR) AS id,
             CAST(user_id AS CHAR) AS user_id,

             assignment_type,

             DATE_FORMAT(
               start_date,
               '%Y-%m-%d'
             ) AS start_date,

             DATE_FORMAT(
               end_date,
               '%Y-%m-%d'
             ) AS end_date,

             cancelled_at,

             DATE_FORMAT(
               UTC_DATE(),
               '%Y-%m-%d'
             ) AS today

           FROM apartment_assignments

           WHERE id = ?
             AND apartment_id = ?

           FOR UPDATE`,
          [assignmentId, apartmentId]
        );

      if (rows.length === 0) {
        throw new ApiError(
          404,
          "Assignment not found."
        );
      }

      const row = rows[0];

      // Cancelled assignments are immutable.

      if (row.cancelled_at !== null) {
        throw new ApiError(
          409,
          "Cancelled assignments cannot be ended or modified."
        );
      }

      const startDate = String(
        row.start_date
      );

      const existingEndDate =
        row.end_date === null
          ? null
          : String(row.end_date);

      const today = String(row.today);

      // Historical assignments cannot be modified.

      if (
        existingEndDate !== null &&
        existingEndDate < today
      ) {
        throw new ApiError(
          409,
          "Historical assignments cannot be modified."
        );
      }

      // Upcoming assignments require cancellation.

      if (startDate > today) {
        throw new ApiError(
          409,
          "Upcoming assignments must be cancelled instead of ended."
        );
      }

      // Validate the requested end date.

      if (endDate < startDate) {
        throw new ApiError(
          422,
          "End date can't be before the start date.",
          {
            endDate:
              `Pick ${startDate} or later.`,
          }
        );
      }

      // Ending may shorten an assignment,
      // but it cannot extend an existing end date.

      if (
        existingEndDate !== null &&
        endDate > existingEndDate
      ) {
        throw new ApiError(
          422,
          "An assignment cannot be extended through this operation.",
          {
            endDate:
              `Pick ${existingEndDate} or earlier.`,
          }
        );
      }

      // Idempotent request: nothing changed.

      if (existingEndDate === endDate) {
        return getAssignment(
          conn,
          assignmentId
        );
      }

      // Update the assignment without deleting it.

      await conn.query(
        `UPDATE apartment_assignments

         SET
           end_date = ?,
           ended_by = ?,
           ended_at = UTC_TIMESTAMP(3)

         WHERE id = ?
           AND apartment_id = ?`,
        [
          endDate,
          actorId,
          assignmentId,
          apartmentId,
        ]
      );

      // Record the termination in the same transaction.

      await createAuditLog(conn, {
        actorUserId: actorId,
        buildingId,

        action: "APARTMENT_ASSIGNMENT_ENDED",

        entityType: "APARTMENT_ASSIGNMENT",
        entityId: assignmentId,

        metadata: {
          apartmentId,
          userId: String(row.user_id),
          assignmentType: row.assignment_type,
          startDate,
          previousEndDate: existingEndDate,
          newEndDate: endDate,
        },
      });

      return getAssignment(
        conn,
        assignmentId
      );
    }
  );
}

// ======================================================
// CANCEL ASSIGNMENT
// ======================================================

/**
 * Cancel an upcoming assignment without deleting it
 * or changing its original dates.
 *
 * Rules:
 * - Only building administrators can cancel.
 * - Only upcoming assignments can be cancelled.
 * - A cancellation reason is mandatory.
 * - Cancelled assignments cannot be restored.
 * - Original assignment dates are preserved.
 * - Cancellation is recorded in the audit log.
 */
export async function cancelAssignment(
  apartmentId: string,
  assignmentId: string,
  reason: string,
  actorId: string
): Promise<Assignment> {
  const cancellationReason = reason.trim();

  if (
    cancellationReason.length === 0 ||
    cancellationReason.length > 500
  ) {
    throw new ApiError(
      422,
      "A valid cancellation reason is required.",
      {
        reason:
          "Enter a reason between 1 and 500 characters.",
      }
    );
  }

  return withApartmentLock(
    apartmentId,
    actorId,
    async (conn, buildingId) => {
      const [rows] =
        await conn.query<RowDataPacket[]>(
          `SELECT
             CAST(id AS CHAR) AS id,
             CAST(user_id AS CHAR) AS user_id,

             assignment_type,

             DATE_FORMAT(
               start_date,
               '%Y-%m-%d'
             ) AS start_date,

             DATE_FORMAT(
               end_date,
               '%Y-%m-%d'
             ) AS end_date,

             cancelled_at,

             DATE_FORMAT(
               UTC_DATE(),
               '%Y-%m-%d'
             ) AS today

           FROM apartment_assignments

           WHERE id = ?
             AND apartment_id = ?

           FOR UPDATE`,
          [assignmentId, apartmentId]
        );

      if (rows.length === 0) {
        throw new ApiError(
          404,
          "Assignment not found."
        );
      }

      const row = rows[0];

      // Prevent duplicate cancellation.

      if (row.cancelled_at !== null) {
        throw new ApiError(
          409,
          "This assignment is already cancelled."
        );
      }

      // Only assignments that have not started
      // can be cancelled.

      if (
        String(row.start_date) <=
        String(row.today)
      ) {
        throw new ApiError(
          409,
          "Only upcoming assignments can be cancelled."
        );
      }

      // Soft cancellation: preserve the original
      // assignment and its original dates.

      await conn.query(
        `UPDATE apartment_assignments

         SET
           cancelled_at = UTC_TIMESTAMP(3),
           cancelled_by = ?,
           cancellation_reason = ?

         WHERE id = ?
           AND apartment_id = ?`,
        [
          actorId,
          cancellationReason,
          assignmentId,
          apartmentId,
        ]
      );

      // Record cancellation in the same transaction.

      await createAuditLog(conn, {
        actorUserId: actorId,
        buildingId,

        action: "APARTMENT_ASSIGNMENT_CANCELLED",

        entityType: "APARTMENT_ASSIGNMENT",
        entityId: assignmentId,

        metadata: {
          apartmentId,
          userId: String(row.user_id),
          assignmentType: row.assignment_type,
          startDate: row.start_date,
          endDate: row.end_date,
          reason: cancellationReason,
        },
      });

      return getAssignment(
        conn,
        assignmentId
      );
    }
  );
}