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
  | "DUES_DRAFT_CREATED"
  | "DUES_ISSUED"
  | "DUES_REJECTED"
  | "PAYMENT_RECORDED"
  | "PAYMENT_APPROVED"
  | "PAYMENT_REJECTED"
  | "PAYMENT_REVERSAL_REQUESTED"
  | "PAYMENT_REVERSAL_APPROVED"
  | "PAYMENT_REVERSAL_REJECTED";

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