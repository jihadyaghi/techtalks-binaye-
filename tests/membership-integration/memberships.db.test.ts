
import { strict as assert } from "node:assert";
import {
  after,
  before,
  beforeEach,
  describe,
  it,
} from "node:test";

import type { RowDataPacket } from "mysql2/promise";

import {
  adminConnection,
  createTestDatabase,
  ids,
  testDb,
} from "../support/payments-db.ts";

type Service = typeof import("@/lib/memberships/service");

let svc: Service;
let closePool: (() => Promise<void>) | undefined;

const B = ids.building;
const ADMIN = ids.adminA;
const DATABASE = "binaye_membership_test";

// ==========================================
// Database helpers
// ==========================================

async function sql<T = unknown>(
  query: string,
  params: unknown[] = []
): Promise<T> {
  assert.equal(
    testDb.name,
    DATABASE,
    "Unsafe database name."
  );

  const db = await adminConnection();

  try {
    const [rows] = await db.query(query, params);
    return rows as T;
  } finally {
    await db.end();
  }
}

async function expectError(
  promise: Promise<unknown>,
  status: number,
  code: string
): Promise<void> {
  await assert.rejects(
    promise,
    (error: {
      status?: number;
      code?: string;
      message?: string;
    }) => {
      assert.equal(
        error.status,
        status,
        error.message
      );

      assert.equal(
        error.code,
        code,
        error.message
      );

      return true;
    }
  );
}

async function getMembershipId(
  buildingId: string,
  userId: string
): Promise<string> {
  const rows = await sql<
    (RowDataPacket & { id: string })[]
  >(
    `SELECT CAST(id AS CHAR) AS id
     FROM building_memberships
     WHERE building_id = ?
       AND user_id = ?`,
    [buildingId, userId]
  );

  assert.equal(rows.length, 1);

  return rows[0].id;
}

async function getUserEmail(
  userId: string
): Promise<string> {
  const rows = await sql<
    (RowDataPacket & { email: string })[]
  >(
    `SELECT email
     FROM users
     WHERE id = ?`,
    [userId]
  );

  assert.equal(rows.length, 1);

  return rows[0].email;
}

async function countMemberships(
  buildingId: string,
  userId: string
): Promise<number> {
  const rows = await sql<
    (RowDataPacket & { total: number })[]
  >(
    `SELECT COUNT(*) AS total
     FROM building_memberships
     WHERE building_id = ?
       AND user_id = ?`,
    [buildingId, userId]
  );

  return Number(rows[0].total);
}

async function getMemberAudit(
  membershipId: string
) {
  return sql<
    {
      actorUserId: string;
      action: string;
      metadata: unknown;
    }[]
  >(
    `SELECT
       CAST(actor_user_id AS CHAR) AS actorUserId,
       action,
       metadata
     FROM audit_logs
     WHERE building_id = ?
       AND entity_type = 'BUILDING_MEMBERSHIP'
       AND entity_id = ?
     ORDER BY id`,
    [B, membershipId]
  );
}
async function createAssignmentFixture(
  status: "CURRENT" | "UPCOMING" | "PAST" | "CANCELLED"
): Promise<void> {
  const periods = {
    CURRENT: {
      start: "DATE_SUB(UTC_DATE(), INTERVAL 10 DAY)",
      end: "NULL",
    },
    UPCOMING: {
      start: "DATE_ADD(UTC_DATE(), INTERVAL 10 DAY)",
      end: "NULL",
    },
    PAST: {
      start: "DATE_SUB(UTC_DATE(), INTERVAL 30 DAY)",
      end: "DATE_SUB(UTC_DATE(), INTERVAL 10 DAY)",
    },
    CANCELLED: {
      start: "DATE_ADD(UTC_DATE(), INTERVAL 10 DAY)",
      end: "NULL",
    },
  };

  const period = periods[status];

  await sql(
    `INSERT INTO apartment_assignments (
       apartment_id,
       user_id,
       assignment_type,
       start_date,
       end_date,
       created_by,
       cancelled_at,
       cancelled_by,
       cancellation_reason
     )
     VALUES (
       ?,
       ?,
       'OWNER',
       ${period.start},
       ${period.end},
       ?,
       ${status === "CANCELLED" ? "UTC_TIMESTAMP(3)" : "NULL"},
       ?,
       ?
     )`,
    [
      "11",
      ids.resident,
      ADMIN,
      status === "CANCELLED" ? ADMIN : null,
      status === "CANCELLED"
        ? "Integration test cancellation"
        : null,
    ]
  );
}

// ==========================================
// Reset test fixtures
// ==========================================

async function resetMembershipFixtures(): Promise<void> {
  assert.equal(
    testDb.name,
    DATABASE,
    "Fixture reset requires the membership test database."
  );

  const db = await adminConnection();

  try {
    await db.beginTransaction();

    // Remove assignment fixtures.
    await db.query(
      "DELETE FROM apartment_assignments"
    );

    // Remove membership audit records.
    await db.query(
      `DELETE FROM audit_logs
       WHERE entity_type = 'BUILDING_MEMBERSHIP'`
    );

    // Remove roles belonging to additional memberships.
    await db.query(
      `DELETE mr
       FROM membership_roles mr
       JOIN building_memberships m
         ON m.id = mr.membership_id
       WHERE m.building_id = ?
         AND m.user_id = ?`,
      [B, ids.outsider]
    );

    // Remove additional memberships created by tests.
    await db.query(
      `DELETE FROM building_memberships
       WHERE building_id = ?
         AND user_id = ?`,
      [B, ids.outsider]
    );

    // Restore user accounts.
    await db.query(
      `UPDATE users
       SET is_active = 1`
    );

    // Restore membership statuses.
    await db.query(
      `UPDATE building_memberships
       SET status = 'ACTIVE',
           deactivated_at = NULL`
    );

    // Find the original resident membership.
    const [rows] = await db.query<
      (RowDataPacket & { id: string })[]
    >(
      `SELECT CAST(id AS CHAR) AS id
       FROM building_memberships
       WHERE building_id = ?
         AND user_id = ?`,
      [B, ids.resident]
    );

    assert.equal(rows.length, 1);

    const membershipId = rows[0].id;

    // Remove roles changed by previous tests.
    await db.query(
      `DELETE FROM membership_roles
       WHERE membership_id = ?`,
      [membershipId]
    );

    // Restore the original RESIDENT role.
    await db.query(
      `INSERT INTO membership_roles (
         membership_id,
         role_id
       )
       SELECT ?, id
       FROM roles
       WHERE code = 'RESIDENT'`,
      [membershipId]
    );

    await db.commit();
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    await db.end();
  }
}

// ==========================================
// Membership database integration tests
// ==========================================

describe(
  "Membership Management - database integration",
  {
    skip:
      !testDb.enabled &&
      "Set TEST_DB_HOST to run",
    timeout: 120000,
    concurrency: false,
  },
  () => {
    // ------------------------------------------
    // Test lifecycle
    // ------------------------------------------

    before(async () => {
      assert.equal(
        testDb.name,
        DATABASE,
        "Membership tests require an isolated database."
      );

      await createTestDatabase();

      process.env.DB_HOST = testDb.host;
      process.env.DB_PORT = String(testDb.port);
      process.env.DB_USER = testDb.user;
      process.env.DB_PASSWORD = testDb.password;
      process.env.DB_NAME = testDb.name;

      svc = await import(
        "@/lib/memberships/service"
      );

      const pool = (
        await import("@/lib/db")
      ).default;

      closePool = () => pool.end();
    });

    beforeEach(async () => {
      await resetMembershipFixtures();
    });

    after(async () => {
      await closePool?.();
    });

    // ------------------------------------------
    // 1. Member retrieval
    // ------------------------------------------

    describe("Member retrieval", () => {
      it("MEM-T01 lists members of the requested building", async () => {
        const result = await svc.getMembers(
          B,
          ADMIN
        );

        assert.ok(result.members.length > 0);

        assert.ok(
          result.members.every(
            (member) => member.buildingId === B
          )
        );

        assert.ok(
          result.members.some(
            (member) =>
              member.userId === ADMIN &&
              member.roles.includes(
                "BUILDING_ADMIN"
              )
          )
        );

        assert.equal(
          result.permissions.canViewMembers,
          true
        );

        assert.equal(
          result.permissions.canAddMembers,
          true
        );
      });

      it("MEM-T02 retrieves member details", async () => {
        const membershipId =
          await getMembershipId(
            B,
            ids.resident
          );

        const { member } =
          await svc.getMemberDetails(
            B,
            membershipId,
            ADMIN
          );

        assert.equal(
          member.membershipId,
          membershipId
        );

        assert.equal(
          member.userId,
          ids.resident
        );

        assert.equal(member.buildingId, B);

        assert.deepEqual(
          member.roles,
          ["RESIDENT"]
        );
      });
    });

    // ------------------------------------------
    // 2. Authorization
    // ------------------------------------------

    describe("Authorization", () => {
      it("MEM-T03 denies treasurer access", async () => {
        await expectError(
          svc.getMembers(B, ids.treasurer),
          403,
          "FORBIDDEN"
        );
      });

      it("MEM-T04 denies resident access", async () => {
        await expectError(
          svc.getMembers(B, ids.resident),
          403,
          "FORBIDDEN"
        );
      });

      it("MEM-T05 denies users from another building", async () => {
        await expectError(
          svc.getMembers(B, ids.outsider),
          403,
          "FORBIDDEN"
        );
      });

      it("MEM-T06 prevents cross-building member access", async () => {
        const membershipId =
          await getMembershipId(
            ids.otherBuilding,
            ids.outsider
          );

        await expectError(
          svc.getMemberDetails(
            B,
            membershipId,
            ADMIN
          ),
          404,
          "NOT_FOUND"
        );

        await expectError(
          svc.updateMemberRoles(
            B,
            membershipId,
            ADMIN,
            { roles: ["RESIDENT"] }
          ),
          404,
          "NOT_FOUND"
        );

        await expectError(
          svc.changeMemberStatus(
            B,
            membershipId,
            ADMIN,
            { status: "INACTIVE" }
          ),
          404,
          "NOT_FOUND"
        );
      });
    });

    // ------------------------------------------
    // 3. Member creation
    // ------------------------------------------

    describe("Member creation", () => {
      it("MEM-T07 rejects an unregistered email", async () => {
        await expectError(
          svc.addMember(B, ADMIN, {
            email: "missing-member@example.invalid",
            roles: ["RESIDENT"],
          }),
          422,
          "USER_NOT_ELIGIBLE"
        );
      });

      it("MEM-T08 rejects duplicate memberships", async () => {
        const email = await getUserEmail(
          ids.resident
        );

        await expectError(
          svc.addMember(B, ADMIN, {
            email,
            roles: ["RESIDENT"],
          }),
          409,
          "MEMBERSHIP_ALREADY_EXISTS"
        );

        assert.equal(
          await countMemberships(
            B,
            ids.resident
          ),
          1
        );
      });

      it("MEM-T09 rejects inactive user accounts", async () => {
        const email = await getUserEmail(
          ids.outsider
        );

        await sql(
          "UPDATE users SET is_active = 0 WHERE id = ?",
          [ids.outsider]
        );

        try {
          await expectError(
            svc.addMember(B, ADMIN, {
              email,
              roles: ["RESIDENT"],
            }),
            422,
            "USER_NOT_ELIGIBLE"
          );

          assert.equal(
            await countMemberships(
              B,
              ids.outsider
            ),
            0
          );
        } finally {
          await sql(
            "UPDATE users SET is_active = 1 WHERE id = ?",
            [ids.outsider]
          );
        }
      });

      it("MEM-T10 adds a registered user with multiple roles", async () => {
        const email = await getUserEmail(
          ids.outsider
        );

        const { member } = await svc.addMember(
          B,
          ADMIN,
          {
            email,
            roles: [
              "RESIDENT",
              "TREASURER",
            ],
          }
        );

        assert.equal(
          member.userId,
          ids.outsider
        );

        assert.equal(member.buildingId, B);
        assert.equal(member.status, "ACTIVE");

        assert.deepEqual(member.roles, [
          "TREASURER",
          "RESIDENT",
        ]);

        assert.equal(
          await countMemberships(
            B,
            ids.outsider
          ),
          1
        );

        const audit = await getMemberAudit(
          member.membershipId
        );

        assert.equal(audit.length, 1);

        assert.equal(
          audit[0].action,
          "BUILDING_MEMBER_ADDED"
        );

        assert.equal(
          audit[0].actorUserId,
          ADMIN
        );
      });
    });

    // ------------------------------------------
    // 4. Role management
    // ------------------------------------------

    describe("Role management", () => {
      it("MEM-T11 updates member roles", async () => {
        const membershipId =
          await getMembershipId(
            B,
            ids.resident
          );

        const { member } =
          await svc.updateMemberRoles(
            B,
            membershipId,
            ADMIN,
            {
              roles: [
                "TREASURER",
                "RESIDENT",
              ],
            }
          );

        assert.deepEqual(member.roles, [
          "TREASURER",
          "RESIDENT",
        ]);

        const audit =
          await getMemberAudit(membershipId);

        assert.equal(audit.length, 1);

        assert.equal(
          audit[0].action,
          "BUILDING_MEMBER_ROLES_UPDATED"
        );

        assert.equal(
          audit[0].actorUserId,
          ADMIN
        );
      });

      it("MEM-T12 does not audit unchanged roles", async () => {
        const membershipId =
          await getMembershipId(
            B,
            ids.resident
          );

        const { member } =
          await svc.getMemberDetails(
            B,
            membershipId,
            ADMIN
          );

        const auditBefore =
          await getMemberAudit(membershipId);

        const result =
          await svc.updateMemberRoles(
            B,
            membershipId,
            ADMIN,
            { roles: member.roles }
          );

        const auditAfter =
          await getMemberAudit(membershipId);

        assert.deepEqual(
          result.member.roles,
          member.roles
        );

        assert.deepEqual(
          auditAfter,
          auditBefore
        );
      });
    });

    // ------------------------------------------
    // 5. Membership lifecycle
    // ------------------------------------------

    describe("Membership lifecycle", () => {
      it("MEM-T13 deactivates a member", async () => {
        const membershipId =
          await getMembershipId(
            B,
            ids.resident
          );

        const { member } =
          await svc.changeMemberStatus(
            B,
            membershipId,
            ADMIN,
            { status: "INACTIVE" }
          );

        assert.equal(
          member.status,
          "INACTIVE"
        );

        assert.ok(member.deactivatedAt);

        const audit =
          await getMemberAudit(membershipId);

        assert.equal(audit.length, 1);

        assert.equal(
          audit[0].action,
          "BUILDING_MEMBER_DEACTIVATED"
        );

        assert.equal(
          audit[0].actorUserId,
          ADMIN
        );
      });

      it("MEM-T14 reactivates a member", async () => {
        const membershipId =
          await getMembershipId(
            B,
            ids.resident
          );

        // Prepare an inactive membership within this test.
        const deactivated =
          await svc.changeMemberStatus(
            B,
            membershipId,
            ADMIN,
            { status: "INACTIVE" }
          );

        assert.equal(
          deactivated.member.status,
          "INACTIVE"
        );

        // Reactivate the membership.
        const { member } =
          await svc.changeMemberStatus(
            B,
            membershipId,
            ADMIN,
            { status: "ACTIVE" }
          );

        assert.equal(
          member.status,
          "ACTIVE"
        );

        assert.equal(
          member.deactivatedAt,
          null
        );

        assert.deepEqual(
          member.roles,
          ["RESIDENT"]
        );

        const audit =
          await getMemberAudit(membershipId);

        assert.deepEqual(
          audit.map(
            (entry) => entry.action
          ),
          [
            "BUILDING_MEMBER_DEACTIVATED",
            "BUILDING_MEMBER_ACTIVATED",
          ]
        );

        assert.ok(
          audit.every(
            (entry) =>
              entry.actorUserId === ADMIN
          )
        );
      });
    });

    // ------------------------------------------
    // 6. Last administrator protection
    // ------------------------------------------

    describe("Administrator protection", () => {
      it("MEM-T15 protects the last active administrator", async () => {
        const membershipId =
          await getMembershipId(
            ids.soloBuilding,
            ids.solo
          );

        await expectError(
          svc.updateMemberRoles(
            ids.soloBuilding,
            membershipId,
            ids.solo,
            { roles: ["RESIDENT"] }
          ),
          409,
          "LAST_BUILDING_ADMIN"
        );

        await expectError(
          svc.changeMemberStatus(
            ids.soloBuilding,
            membershipId,
            ids.solo,
            { status: "INACTIVE" }
          ),
          409,
          "LAST_BUILDING_ADMIN"
        );

        const { member } =
          await svc.getMemberDetails(
            ids.soloBuilding,
            membershipId,
            ids.solo
          );

        assert.equal(
          member.status,
          "ACTIVE"
        );

        assert.ok(
          member.roles.includes(
            "BUILDING_ADMIN"
          )
        );
      });
    });

    // ------------------------------------------
    // 7. Apartment assignment protection
    // ------------------------------------------

    describe("Apartment assignment protection", () => {
      it("MEM-T16 prevents deactivation with a current assignment", async () => {
        await createAssignmentFixture("CURRENT");

        const membershipId =
          await getMembershipId(B, ids.resident);

        await expectError(
          svc.changeMemberStatus(
            B,
            membershipId,
            ADMIN,
            { status: "INACTIVE" }
          ),
          409,
          "ACTIVE_APARTMENT_ASSIGNMENTS"
        );

        const { member } =
          await svc.getMemberDetails(
            B,
            membershipId,
            ADMIN
          );

        assert.equal(member.status, "ACTIVE");

        assert.equal(
          (await getMemberAudit(membershipId)).length,
          0
        );
      });

      it("MEM-T17 prevents removing RESIDENT with a current assignment", async () => {
        await createAssignmentFixture("CURRENT");

        const membershipId =
          await getMembershipId(B, ids.resident);

        await expectError(
          svc.updateMemberRoles(
            B,
            membershipId,
            ADMIN,
            { roles: ["TREASURER"] }
          ),
          409,
          "ACTIVE_APARTMENT_ASSIGNMENTS"
        );

        const { member } =
          await svc.getMemberDetails(
            B,
            membershipId,
            ADMIN
          );

        assert.deepEqual(member.roles, ["RESIDENT"]);

        assert.equal(
          (await getMemberAudit(membershipId)).length,
          0
        );
      });

      it("MEM-T18 prevents deactivation with an upcoming assignment", async () => {
        await createAssignmentFixture("UPCOMING");

        const membershipId =
          await getMembershipId(B, ids.resident);

        await expectError(
          svc.changeMemberStatus(
            B,
            membershipId,
            ADMIN,
            { status: "INACTIVE" }
          ),
          409,
          "ACTIVE_APARTMENT_ASSIGNMENTS"
        );

        const { member } =
          await svc.getMemberDetails(
            B,
            membershipId,
            ADMIN
          );

        assert.equal(member.status, "ACTIVE");
      });

      it("MEM-T19 prevents removing RESIDENT with an upcoming assignment", async () => {
        await createAssignmentFixture("UPCOMING");

        const membershipId =
          await getMembershipId(B, ids.resident);

        await expectError(
          svc.updateMemberRoles(
            B,
            membershipId,
            ADMIN,
            { roles: ["TREASURER"] }
          ),
          409,
          "ACTIVE_APARTMENT_ASSIGNMENTS"
        );

        const { member } =
          await svc.getMemberDetails(
            B,
            membershipId,
            ADMIN
          );

        assert.deepEqual(member.roles, ["RESIDENT"]);
      });

      it("MEM-T20 allows deactivation with only past assignments", async () => {
        await createAssignmentFixture("PAST");

        const membershipId =
          await getMembershipId(B, ids.resident);

        const { member } =
          await svc.changeMemberStatus(
            B,
            membershipId,
            ADMIN,
            { status: "INACTIVE" }
          );

        assert.equal(member.status, "INACTIVE");
        assert.ok(member.deactivatedAt);
      });

      it("MEM-T21 allows removing RESIDENT with only past assignments", async () => {
        await createAssignmentFixture("PAST");

        const membershipId =
          await getMembershipId(B, ids.resident);

        const { member } =
          await svc.updateMemberRoles(
            B,
            membershipId,
            ADMIN,
            { roles: ["TREASURER"] }
          );

        assert.deepEqual(member.roles, ["TREASURER"]);
      });

      it("MEM-T22 allows deactivation with only cancelled assignments", async () => {
        await createAssignmentFixture("CANCELLED");

        const membershipId =
          await getMembershipId(B, ids.resident);

        const { member } =
          await svc.changeMemberStatus(
            B,
            membershipId,
            ADMIN,
            { status: "INACTIVE" }
          );

        assert.equal(member.status, "INACTIVE");
      });

      it("MEM-T23 allows removing RESIDENT with only cancelled assignments", async () => {
        await createAssignmentFixture("CANCELLED");

        const membershipId =
          await getMembershipId(B, ids.resident);

        const { member } =
          await svc.updateMemberRoles(
            B,
            membershipId,
            ADMIN,
            { roles: ["TREASURER"] }
          );

        assert.deepEqual(member.roles, ["TREASURER"]);
      });

      it("MEM-T24 allows adding roles while retaining RESIDENT", async () => {
        await createAssignmentFixture("CURRENT");

        const membershipId =
          await getMembershipId(B, ids.resident);

        const { member } =
          await svc.updateMemberRoles(
            B,
            membershipId,
            ADMIN,
            {
              roles: ["TREASURER", "RESIDENT"],
            }
          );

        assert.deepEqual(member.roles, [
          "TREASURER",
          "RESIDENT",
        ]);

        assert.equal(member.status, "ACTIVE");
      });
    });

    // ------------------------------------------
    // 8. Transaction rollback
    // ------------------------------------------

    describe("Transaction rollback", () => {
      async function withAuditUnavailable(
        operation: () => Promise<unknown>
      ): Promise<void> {
        await sql("RENAME TABLE audit_logs TO audit_logs_offline");
        try {
          await assert.rejects(operation, (error: { code?: string; message?: string }) => {
            assert.equal(error.code, "ER_NO_SUCH_TABLE", error.message);
            assert.match(error.message ?? "", /audit_logs/);
            return true;
          });
        } finally {
          await sql("RENAME TABLE audit_logs_offline TO audit_logs");
        }
      }

      it("MEM-T25 rolls back member creation when audit logging fails", async () => {
        const email = await getUserEmail(ids.outsider);
        assert.equal(await countMemberships(B, ids.outsider), 0);

        await withAuditUnavailable(() =>
          svc.addMember(B, ADMIN, { email, roles: ["RESIDENT"] })
        );

        assert.equal(await countMemberships(B, ids.outsider), 0);
      });

      it("MEM-T26 rolls back role changes when audit logging fails", async () => {
        const membershipId = await getMembershipId(B, ids.resident);
        const before = await svc.getMemberDetails(B, membershipId, ADMIN);
        const auditBefore = await getMemberAudit(membershipId);

        await withAuditUnavailable(() =>
          svc.updateMemberRoles(B, membershipId, ADMIN, {
            roles: ["TREASURER", "RESIDENT"],
          })
        );

        const after = await svc.getMemberDetails(B, membershipId, ADMIN);
        assert.deepEqual(after.member, before.member);
        assert.deepEqual(await getMemberAudit(membershipId), auditBefore);
      });

      it("MEM-T27 rolls back status changes when audit logging fails", async () => {
        const membershipId = await getMembershipId(B, ids.resident);
        const before = await svc.getMemberDetails(B, membershipId, ADMIN);
        const auditBefore = await getMemberAudit(membershipId);

        await withAuditUnavailable(() =>
          svc.changeMemberStatus(B, membershipId, ADMIN, { status: "INACTIVE" })
        );

        const after = await svc.getMemberDetails(B, membershipId, ADMIN);
        assert.deepEqual(after.member, before.member);
        assert.deepEqual(await getMemberAudit(membershipId), auditBefore);
      });
    });

    // ------------------------------------------
    // 9. Concurrency protection
    // ------------------------------------------

    describe("Concurrency protection", () => {
      it("MEM-T28 prevents concurrent duplicate memberships", async () => {
        const email = await getUserEmail(ids.outsider);
        const results = await Promise.allSettled([
          svc.addMember(B, ADMIN, { email, roles: ["RESIDENT"] }),
          svc.addMember(B, ADMIN, { email, roles: ["RESIDENT"] }),
        ]);
        const successes = results.filter((r) => r.status === "fulfilled");
        const failures = results.filter((r) => r.status === "rejected");
        assert.equal(successes.length, 1);
        assert.equal(failures.length, 1);
        assert.equal(failures[0].reason.status, 409);
        assert.equal(failures[0].reason.code, "MEMBERSHIP_ALREADY_EXISTS");
        assert.equal(await countMemberships(B, ids.outsider), 1);
        const membershipId = await getMembershipId(B, ids.outsider);
        const audit = await getMemberAudit(membershipId);
        assert.deepEqual(audit.map((entry) => entry.action), ["BUILDING_MEMBER_ADDED"]);
      });

      it("MEM-T29 preserves an active administrator during concurrent deactivation", async () => {
        const first = await getMembershipId(B, ADMIN);
        const second = await getMembershipId(B, ids.adminB);
        const results = await Promise.allSettled([
          svc.changeMemberStatus(B, first, ADMIN, { status: "INACTIVE" }),
          svc.changeMemberStatus(B, second, ids.adminB, { status: "INACTIVE" }),
        ]);
        const successes = results.filter((r) => r.status === "fulfilled");
        const failures = results.filter((r) => r.status === "rejected");
        assert.equal(successes.length, 1);
        assert.equal(failures.length, 1);
        assert.equal(failures[0].reason.status, 409);
        assert.equal(failures[0].reason.code, "LAST_BUILDING_ADMIN");
        const rows = await sql<(RowDataPacket & { total: number })[]>(
          `SELECT COUNT(DISTINCT m.id) AS total
           FROM building_memberships m
           JOIN users u ON u.id = m.user_id
           JOIN membership_roles mr ON mr.membership_id = m.id
           JOIN roles r ON r.id = mr.role_id
           WHERE m.building_id = ? AND m.status = 'ACTIVE'
             AND u.is_active = 1 AND r.code = 'BUILDING_ADMIN'`,
          [B]
        );
        assert.equal(Number(rows[0].total), 1);
        const audit = [...await getMemberAudit(first), ...await getMemberAudit(second)];
        assert.deepEqual(audit.map((entry) => entry.action), ["BUILDING_MEMBER_DEACTIVATED"]);
      });
    });
  }
);
