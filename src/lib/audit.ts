import "server-only";
import type { PoolConnection } from "mysql2/promise";

export type AuditAction =
  | "BUILDING_REQUEST_CREATED"
  | "BUILDING_REQUEST_RESUBMITTED"
  | "BUILDING_REQUEST_APPROVED"
  | "BUILDING_REQUEST_REJECTED"
  | "BUILDING_CREATED"
  | "BUILDING_ADMIN_ASSIGNED"
  | "DEFAULT_CATEGORIES_CREATED"
  | "APARTMENT_CREATED"
  | "APARTMENT_UPDATED"
  | "SHARE_VERSION_APPROVED"
  | "EXPENSE_CREATED"
  | "EXPENSE_UPDATED"
  | "EXPENSE_APPROVED"
  | "EXPENSE_REJECTED"
  | "EXPENSE_ADJUSTMENT_CREATED"
  | "EXPENSE_ADJUSTMENT_APPROVED"
  | "EXPENSE_ADJUSTMENT_REJECTED"
  | "EXPENSE_CATEGORY_CREATED"
  | "EXPENSE_CATEGORY_UPDATED"
  | "DUES_DRAFT_CREATED"
  | "DUES_ISSUED"
  | "DUES_REJECTED"
  | "PAYMENT_RECORDED"
  | "PAYMENT_APPROVED"
  | "PAYMENT_REJECTED"
  | "PAYMENT_REVERSAL_REQUESTED"
  | "PAYMENT_REVERSAL_APPROVED"
  | "PAYMENT_REVERSAL_REJECTED"
  | "BUILDING_MEMBER_ADDED"
  | "BUILDING_MEMBER_ROLES_UPDATED"
  | "BUILDING_MEMBER_ACTIVATED"
  | "BUILDING_MEMBER_DEACTIVATED"
  | "APARTMENT_ASSIGNMENT_CREATED"
  | "APARTMENT_ASSIGNMENT_ENDED"
  | "APARTMENT_ASSIGNMENT_CANCELLED";

export interface CreateAuditLogInput {
  actorUserId: string;
  buildingId?: string | null;
  action: AuditAction;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown> | null;
}

export async function createAuditLog(
  connection: PoolConnection,
  input: CreateAuditLogInput
): Promise<void> {
  await connection.execute(
    `INSERT INTO audit_logs (
        actor_user_id,
        building_id,
        action,
        entity_type,
        entity_id,
        metadata
    ) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.actorUserId,
      input.buildingId ?? null,
      input.action,
      input.entityType,
      input.entityId,
      input.metadata
        ? JSON.stringify(input.metadata)
        : null,
    ]
  );
}