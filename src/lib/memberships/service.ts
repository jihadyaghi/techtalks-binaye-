import "server-only";

import type { PoolConnection } from "mysql2/promise";

import pool from "@/lib/db";
import { HttpError, requirePathId } from "@/lib/http";
import { createAuditLog } from "@/lib/audit";

import {
  membershipPermissionsFor,
  requireMembershipAccess,
} from "./permissions";

import {
  lockMembershipBuilding,
  listBuildingMembers,
  getBuildingMember,
  findRegisteredUserByEmail,
  findMembershipByUser,
  insertBuildingMember,
  replaceMembershipRoles,
  updateMembershipStatus,
  countActiveBuildingAdmins,
  hasCurrentOrFutureAssignments,
} from "./repository";

import {
  parseAddMemberInput,
  parseUpdateMemberRolesInput,
  parseUpdateMemberStatusInput,
} from "./validation";

import type {
  BuildingMember,
  MembershipAccess,
  MembershipRole,
  MembersResult,
  MembershipMutationResult,
} from "./types";

function notFound(): never {
  throw new HttpError(
    404,
    "Building member not found.",
    "NOT_FOUND"
  );
}

function conflict(
  message: string,
  code: string
): never {
  throw new HttpError(409, message, code);
}

async function withMembershipTransaction<T>(
  buildingId: string,
  userId: string,
  operation: (
    connection: PoolConnection,
    access: MembershipAccess
  ) => Promise<T>
): Promise<T> {
  requirePathId(buildingId, "Building");

  const connection = await pool.getConnection();

  try {
    await connection.query(
      "SET TRANSACTION ISOLATION LEVEL READ COMMITTED"
    );

    await connection.beginTransaction();

    // Reject unauthorized callers before taking the lock.
    await requireMembershipAccess(
  connection,
  userId,
  buildingId
);

    // Serialize membership mutations within this building.
    await lockMembershipBuilding(
      connection,
      buildingId
    );

    // Recheck permissions after acquiring the lock.
    const access = await requireMembershipAccess(
  connection,
  userId,
  buildingId,
  true
);

    const result = await operation(
      connection,
      access
    );

    await connection.commit();

    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function requireMember(
  connection: PoolConnection,
  buildingId: string,
  membershipId: string
): Promise<BuildingMember> {
  const member = await getBuildingMember(
    connection,
    buildingId,
    membershipId
  );

  if (!member) {
    notFound();
  }

  return member;
}

async function protectLastAdmin(
  connection: PoolConnection,
  buildingId: string,
  member: BuildingMember
): Promise<void> {
  const isActiveAdmin =
    member.status === "ACTIVE" &&
    member.isUserActive &&
    member.roles.includes("BUILDING_ADMIN");

  if (!isActiveAdmin) {
    return;
  }

  const total = await countActiveBuildingAdmins(
    connection,
    buildingId
  );

  if (total <= 1) {
    conflict(
      "The last active building administrator cannot be removed or deactivated.",
      "LAST_BUILDING_ADMIN"
    );
  }
}

async function protectAssignments(
  connection: PoolConnection,
  buildingId: string,
  userId: string
): Promise<void> {
  const hasAssignments =
    await hasCurrentOrFutureAssignments(
      connection,
      buildingId,
      userId
    );

  if (hasAssignments) {
    conflict(
      "This member has current or upcoming apartment assignments. Resolve those assignments first.",
      "ACTIVE_APARTMENT_ASSIGNMENTS"
    );
  }
}

function sameRoles(
  current: MembershipRole[],
  next: MembershipRole[]
): boolean {
  return (
    current.length === next.length &&
    current.every((role) => next.includes(role))
  );
}

// --------------------------------------------------
// 1. List building members
// --------------------------------------------------

export async function getMembers(
  buildingId: string,
    userId: string
): Promise<MembersResult> {
  requirePathId(buildingId, "Building");

  const connection = await pool.getConnection();

  try {
    await connection.query(
      "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"
    );

    await connection.query(
      "START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY"
    );

    const access = await requireMembershipAccess(
  connection,
  userId,
  buildingId
);

    const members = await listBuildingMembers(
      connection,
      buildingId
    );

    await connection.commit();

    return {
      members,
      permissions: membershipPermissionsFor(
        access.roles
      ),
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// --------------------------------------------------
// 2. Get member details
// --------------------------------------------------

export async function getMemberDetails(
  buildingId: string,
  membershipId: string,
    userId: string
): Promise<MembershipMutationResult> {
  requirePathId(buildingId, "Building");
  requirePathId(membershipId, "Member");

  const connection = await pool.getConnection();

  try {
    await connection.query(
      "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"
    );

    await connection.query(
      "START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY"
    );

    await requireMembershipAccess(
  connection,
  userId,
  buildingId
);

    const member = await requireMember(
      connection,
      buildingId,
      membershipId
    );

    await connection.commit();

    return { member };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// --------------------------------------------------
// 3. Add a registered user
// --------------------------------------------------

export async function addMember(
  buildingId: string,
    userId: string,
  input: unknown
): Promise<MembershipMutationResult> {
  const data = parseAddMemberInput(input);

  return withMembershipTransaction(
  buildingId,
  userId,
    async (connection, access) => {
      const user = await findRegisteredUserByEmail(
        connection,
        data.email
      );

      if (!user || !user.isActive) {
        throw new HttpError(
          422,
          "No eligible registered account was found for this email.",
          "USER_NOT_ELIGIBLE"
        );
      }

      const existing = await findMembershipByUser(
        connection,
        buildingId,
        user.id
      );

      if (existing) {
        conflict(
          existing.status === "ACTIVE"
            ? "This user is already a member of the building."
            : "This user has an inactive membership. Reactivate the existing membership instead.",
          "MEMBERSHIP_ALREADY_EXISTS"
        );
      }

      const membershipId =
        await insertBuildingMember(
          connection,
          buildingId,
          user.id
        );

      await replaceMembershipRoles(
        connection,
        buildingId,
        membershipId,
        data.roles
      );

      await createAuditLog(connection, {
        actorUserId: access.userId,
        buildingId,
        action: "BUILDING_MEMBER_ADDED",
        entityType: "BUILDING_MEMBERSHIP",
        entityId: membershipId,
        metadata: {
          userId: user.id,
          roles: data.roles,
          status: "ACTIVE",
        },
      });

      const member = await requireMember(
        connection,
        buildingId,
        membershipId
      );

      return { member };
    }
  );
}

// --------------------------------------------------
// 4. Update member roles
// --------------------------------------------------

export async function updateMemberRoles(
  buildingId: string,
  membershipId: string,
  userId: string,
  input: unknown
): Promise<MembershipMutationResult> {
  requirePathId(membershipId, "Member");

  const data = parseUpdateMemberRolesInput(input);

  return withMembershipTransaction(
  buildingId,
  userId,
  async (connection, access) => {
      const member = await requireMember(
        connection,
        buildingId,
        membershipId
      );

      if (sameRoles(member.roles, data.roles)) {
        return { member };
      }

      const removesAdmin =
        member.roles.includes("BUILDING_ADMIN") &&
        !data.roles.includes("BUILDING_ADMIN");

      if (removesAdmin) {
        await protectLastAdmin(
          connection,
          buildingId,
          member
        );
      }

      const removesResident =
        member.roles.includes("RESIDENT") &&
        !data.roles.includes("RESIDENT");

      if (removesResident) {
        await protectAssignments(
          connection,
          buildingId,
          member.userId
        );
      }

      await replaceMembershipRoles(
        connection,
        buildingId,
        membershipId,
        data.roles
      );

      await createAuditLog(connection, {
        actorUserId: access.userId,
        buildingId,
        action: "BUILDING_MEMBER_ROLES_UPDATED",
        entityType: "BUILDING_MEMBERSHIP",
        entityId: membershipId,
        metadata: {
          userId: member.userId,
          previousRoles: member.roles,
          newRoles: data.roles,
        },
      });

      const updatedMember = await requireMember(
        connection,
        buildingId,
        membershipId
      );

      return { member: updatedMember };
    }
  );
}

// --------------------------------------------------
// 5. Activate or deactivate a membership
// --------------------------------------------------

export async function changeMemberStatus(
  buildingId: string,
  membershipId: string,
  userId: string,
  input: unknown
): Promise<MembershipMutationResult> {
  requirePathId(membershipId, "Member");

  const data = parseUpdateMemberStatusInput(input);

  return withMembershipTransaction(
  buildingId,
  userId,
  async (connection, access) => {
      const member = await requireMember(
        connection,
        buildingId,
        membershipId
      );

      if (member.status === data.status) {
        return { member };
      }

      if (data.status === "INACTIVE") {
        await protectLastAdmin(
          connection,
          buildingId,
          member
        );

        await protectAssignments(
          connection,
          buildingId,
          member.userId
        );
      }

      if (data.status === "ACTIVE") {
        if (!member.isUserActive) {
          conflict(
            "An inactive user account cannot be reactivated through building membership management.",
            "USER_ACCOUNT_INACTIVE"
          );
        }

        if (member.roles.length === 0) {
          conflict(
            "Assign at least one building role before activating this membership.",
            "MEMBERSHIP_ROLES_REQUIRED"
          );
        }
      }

      await updateMembershipStatus(
        connection,
        buildingId,
        membershipId,
        data.status
      );

      await createAuditLog(connection, {
        actorUserId: access.userId,
        buildingId,
        action:
          data.status === "ACTIVE"
            ? "BUILDING_MEMBER_ACTIVATED"
            : "BUILDING_MEMBER_DEACTIVATED",
        entityType: "BUILDING_MEMBERSHIP",
        entityId: membershipId,
        metadata: {
          userId: member.userId,
          previousStatus: member.status,
          newStatus: data.status,
          roles: member.roles,
        },
      });

      const updatedMember = await requireMember(
        connection,
        buildingId,
        membershipId
      );

      return { member: updatedMember };
    }
  );
}