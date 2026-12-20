import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import type { RowDataPacket } from "mysql2/promise";
import type { NewAssignmentInput } from "@/lib/assignments/validation";
import { adminConnection, createTestDatabase, ids, testDb } from "../support/payments-db.ts";

const DATABASE = "binaye_assignment_test";
const B = ids.building;
const A = ids.apt101;
const ADMIN = ids.adminA;
let svc: typeof import("@/lib/assignments/service");
let closePool: (() => Promise<void>) | undefined;

async function sql<T = unknown>(query: string, params: unknown[] = []): Promise<T> {
  assert.equal(testDb.name, DATABASE);
  const db = await adminConnection();
  try {
    const [rows] = await db.query(query, params);
    return rows as T;
  } finally {
    await db.end();
  }
}

function day(offset = 0): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function input(overrides: Partial<NewAssignmentInput> = {}): NewAssignmentInput {
  return { userId: ids.resident, type: "OWNER", startDate: day(-10), endDate: null, notes: null, ...overrides };
}

function create(overrides: Partial<NewAssignmentInput> = {}) {
  return svc.createAssignment(A, B, input(overrides), ADMIN);
}

async function expectStatus(promise: Promise<unknown>, status: number, field?: string) {
  await assert.rejects(promise, (error: { status?: number; message?: string; fieldErrors?: Record<string, string> }) => {
    assert.equal(error.status, status, error.message);
    if (field) assert.ok(error.fieldErrors?.[field]);
    return true;
  });
}

async function audit(id: string) {
  return sql<(RowDataPacket & { action: string; actorId: string })[]>(
    `SELECT action, CAST(actor_user_id AS CHAR) AS actorId FROM audit_logs
     WHERE building_id = ? AND entity_type = 'APARTMENT_ASSIGNMENT' AND entity_id = ? ORDER BY id`, [B, id]);
}

describe("Apartment assignment database integration", {
  skip: !testDb.enabled && "Set TEST_DB_HOST to run", timeout: 120000, concurrency: false,
}, () => {
  before(async () => {
    assert.equal(testDb.name, DATABASE);
    await createTestDatabase();
    process.env.DB_HOST = testDb.host;
    process.env.DB_PORT = String(testDb.port);
    process.env.DB_USER = testDb.user;
    process.env.DB_PASSWORD = testDb.password;
    process.env.DB_NAME = testDb.name;
    svc = await import("@/lib/assignments/service");
    const pool = (await import("@/lib/db")).default;
    closePool = () => pool.end();
  });

  beforeEach(async () => {
    await sql("DELETE FROM apartment_assignments");
    await sql("DELETE FROM audit_logs WHERE entity_type = 'APARTMENT_ASSIGNMENT'");
    await sql("UPDATE building_memberships SET status = 'ACTIVE', deactivated_at = NULL");
    await sql("UPDATE users SET is_active = 1");
    await sql(`DELETE mr FROM membership_roles mr JOIN roles r ON r.id = mr.role_id
      WHERE mr.membership_id = ? AND r.code = 'RESIDENT'`, [ids.treasurer]);
  });

  after(async () => { await closePool?.(); });

  it("ASN-DB01 creates an owner assignment", async () => {
    const a = await create();
    assert.equal(a.type, "OWNER");
    assert.equal(a.userId, ids.resident);
    assert.equal(a.status, "CURRENT");
    assert.deepEqual(await svc.listAssignments(A), [a]);
  });

  it("ASN-DB02 creates a tenant assignment", async () => {
    const a = await create({ type: "TENANT" });
    assert.equal(a.type, "TENANT");
    assert.equal(a.status, "CURRENT");
  });

  it("ASN-DB03 rejects overlapping tenants", async () => {
    await create({ type: "TENANT" });
    await expectStatus(create({ type: "TENANT", startDate: day() }), 409, "startDate");
    assert.equal((await svc.listAssignments(A)).length, 1);
  });

  it("ASN-DB04 rejects overlapping assignments for the same owner", async () => {
    await create();
    await expectStatus(create({ startDate: day() }), 409, "userId");
  });

  it("ASN-DB05 allows multiple different owners", async () => {
    await sql("INSERT INTO membership_roles (membership_id, role_id) SELECT ?, id FROM roles WHERE code = 'RESIDENT'", [ids.treasurer]);
    await create();
    await create({ userId: ids.treasurer });
    assert.equal((await svc.listAssignments(A)).length, 2);
  });

  it("ASN-DB06 rejects inactive memberships and accounts", async () => {
    await sql("UPDATE building_memberships SET status = 'INACTIVE', deactivated_at = UTC_TIMESTAMP(3) WHERE building_id = ? AND user_id = ?", [B, ids.resident]);
    await expectStatus(create(), 422, "userId");
    await sql("UPDATE building_memberships SET status = 'ACTIVE', deactivated_at = NULL WHERE building_id = ? AND user_id = ?", [B, ids.resident]);
    await sql("UPDATE users SET is_active = 0 WHERE id = ?", [ids.resident]);
    await expectStatus(create(), 422, "userId");
  });

  it("ASN-DB07 rejects users without RESIDENT role", async () => {
    await expectStatus(create({ userId: ids.treasurer }), 422, "userId");
  });

  it("ASN-DB08 rejects unauthorized actors", async () => {
    for (const actor of [ids.treasurer, ids.resident, ids.outsider]) {
      await expectStatus(svc.createAssignment(A, B, input(), actor), 403);
    }
  });

  it("ASN-DB09 prevents cross-building assignments", async () => {
    await expectStatus(svc.createAssignment(ids.apt201, B, input(), ADMIN), 404);
    await expectStatus(create({ userId: ids.outsider }), 422, "userId");
    await expectStatus(svc.createAssignment(ids.apt201, ids.otherBuilding, input(), ADMIN), 403);
  });

  it("ASN-DB10 ends a current assignment", async () => {
    const a = await create();
    const ended = await svc.endAssignment(A, a.id, day(), ADMIN);
    assert.equal(ended.endDate, day());
    assert.equal(ended.status, "CURRENT"); // End date is inclusive.
    assert.ok(ended.endedByName);
  });

  it("ASN-DB11 shortens a fixed-term assignment", async () => {
    const a = await create({ endDate: day(30) });
    const ended = await svc.endAssignment(A, a.id, day(5), ADMIN);
    assert.equal(ended.endDate, day(5));
  });

  it("ASN-DB12 rejects extending an assignment", async () => {
    const a = await create({ endDate: day(10) });
    await expectStatus(svc.endAssignment(A, a.id, day(20), ADMIN), 422, "endDate");
    assert.equal((await svc.listAssignments(A))[0].endDate, a.endDate);
  });

  it("ASN-DB13 cancels an upcoming assignment and preserves dates", async () => {
    const a = await create({ startDate: day(10), endDate: day(30) });
    const cancelled = await svc.cancelAssignment(A, a.id, "Plans changed", ADMIN);
    assert.equal(cancelled.status, "CANCELLED");
    assert.equal(cancelled.startDate, a.startDate);
    assert.equal(cancelled.endDate, a.endDate);
    assert.equal(cancelled.cancellationReason, "Plans changed");
    assert.ok(cancelled.cancelledAt);
    assert.ok(cancelled.cancelledByName);
  });

  it("ASN-DB14 rejects cancellation of a current assignment", async () => {
    const a = await create();
    await expectStatus(svc.cancelAssignment(A, a.id, "Plans changed", ADMIN), 409);
    assert.equal((await svc.listAssignments(A))[0].status, "CURRENT");
  });

  it("ASN-DB15 excludes cancelled assignments from overlap checks", async () => {
    const data = { type: "TENANT" as const, startDate: day(10) };
    const a = await create(data);
    await svc.cancelAssignment(A, a.id, "Replacement", ADMIN);
    const replacement = await create(data);
    assert.notEqual(replacement.id, a.id);
    assert.equal(replacement.status, "UPCOMING");
    assert.equal((await svc.listAssignments(A)).length, 2);
  });

  it("ASN-DB16 records creation, ending and cancellation audit logs", async () => {
    const a = await create();
    await svc.endAssignment(A, a.id, day(), ADMIN);
    const b = await create({ startDate: day(10) });
    await svc.cancelAssignment(A, b.id, "Plans changed", ADMIN);
    const first = await audit(a.id);
    const second = await audit(b.id);
    assert.deepEqual(first.map(x => x.action), ["APARTMENT_ASSIGNMENT_CREATED", "APARTMENT_ASSIGNMENT_ENDED"]);
    assert.deepEqual(second.map(x => x.action), ["APARTMENT_ASSIGNMENT_CREATED", "APARTMENT_ASSIGNMENT_CANCELLED"]);
    assert.ok([...first, ...second].every(x => x.actorId === ADMIN));
  });

  it("ASN-DB17 rolls back creation when audit insertion fails", async () => {
    await sql("RENAME TABLE audit_logs TO audit_logs_offline");
    try {
      await assert.rejects(create(), { code: "ER_NO_SUCH_TABLE" });
    } finally {
      await sql("RENAME TABLE audit_logs_offline TO audit_logs");
    }
    assert.equal((await svc.listAssignments(A)).length, 0);
  });

  it("ASN-DB18 serializes concurrent tenant creation", async () => {
    const results = await Promise.allSettled([create({ type: "TENANT" }), create({ type: "TENANT" })]);
    assert.equal(results.filter(x => x.status === "fulfilled").length, 1);
    const rejected = results.filter(x => x.status === "rejected");
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.status, 409);
    const assignments = await svc.listAssignments(A);
    assert.equal(assignments.length, 1);
    assert.equal((await audit(assignments[0].id)).length, 1);
  });
});
