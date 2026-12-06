import "server-only";
import { createAuditLog } from "@/lib/audit";
import {createBuildingRequest,getUserBuildingRequests,getUserBuildingRequestById} from "./repository";
import { detectPotentialDuplicates } from "./duplicates";
import type {BuildingRequest,CreateBuildingRequestInput,} from "./types";
import type {PoolConnection,RowDataPacket} from "mysql2/promise";
import { BuildingServiceError } from "./errors";
import {getBuildingRequestForUpdate,hasResubmittedRequest} from "./repository";
import { getMyBuildings } from "./repository";
import type { MyBuilding } from "./types";
import {withTransaction,NamedLockTimeoutError} from "@/lib/database/transaction";
import { BUILDING_WORKFLOW_LOCK } from "./locks";

async function withBuildingWorkflowTransaction<T>(operation: (connection: PoolConnection) => Promise<T>): Promise<T> {
  try {
    return await withTransaction(operation, {lock: BUILDING_WORKFLOW_LOCK,});
  } 
  catch (error) {
    if (error instanceof NamedLockTimeoutError) {
      throw new BuildingServiceError("APPROVAL_BUSY", "Another building workflow operation is in progress. Please retry.", 409);
    }
    throw error;
  }
}
export async function submitBuildingRequest(userId: string, input: CreateBuildingRequestInput): Promise<BuildingRequest> {
  return withBuildingWorkflowTransaction(async (connection) => {
      const [users] = await connection.execute<(RowDataPacket & { is_active: number })[]>(
      `SELECT is_active
       FROM users
       WHERE id = ?
       FOR UPDATE`,
      [userId]
    );
    if (users[0]?.is_active !== 1) {
      throw new BuildingServiceError("ACCOUNT_INACTIVE", "Your account is inactive", 403);
    }
    const duplicates = await detectPotentialDuplicates(input, null, connection);
    const requestId = await createBuildingRequest(connection, userId, input);
    await createAuditLog(connection, {
      actorUserId: userId,
      action: "BUILDING_REQUEST_CREATED",
      entityType: "BUILDING_REQUEST",
      entityId: requestId,
      metadata: {
        status: "PENDING",
        hasPotentialDuplicates:
          duplicates.hasPotentialDuplicates,
        existingBuildingsCount:
          duplicates.existingBuildings.length,
        pendingRequestsCount:
          duplicates.pendingRequests.length,
      },
    });
    const request = await getBuildingRequestForResponse(connection, requestId, userId);
    if (!request) {
      throw new Error("Failed to retrieve created building request");
    }
    return request;
  });
}
export async function listMyBuildingRequests(
  userId: string
): Promise<BuildingRequest[]> {
  return getUserBuildingRequests(userId);
}
export async function getMyBuildingRequest(
  userId: string,
  requestId: string
): Promise<BuildingRequest | null> {
  return getUserBuildingRequestById(requestId, userId);
}
async function getBuildingRequestForResponse(
  connection: PoolConnection,
  requestId: string,
  userId: string
): Promise<BuildingRequest | null> {
  const [rows] = await connection.execute<(RowDataPacket & BuildingRequest)[]>(
    `SELECT *
     FROM building_requests
     WHERE id = ?
       AND requested_by = ?
     LIMIT 1`,
    [requestId, userId]
  );
  return rows[0] ?? null;
}
export async function resubmitBuildingRequest(userId: string, previousRequestId: string, input: CreateBuildingRequestInput): Promise<BuildingRequest> {
  return withBuildingWorkflowTransaction(async (connection) => {
    const [users] = await connection.execute<(RowDataPacket & { is_active: number })[]>(
      `SELECT is_active
       FROM users
       WHERE id = ?
       FOR UPDATE`,
      [userId]
    );
    if (users[0]?.is_active !== 1) {
      throw new BuildingServiceError("ACCOUNT_INACTIVE", "Your account is inactive", 403);
    }
    const previousRequest = await getBuildingRequestForUpdate(connection, previousRequestId);
    if (!previousRequest || previousRequest.requested_by !== userId) {
      throw new BuildingServiceError("REQUEST_NOT_FOUND", "Building request not found", 404);
    }
    if (previousRequest.status !== "REJECTED") {
      throw new BuildingServiceError("INVALID_REQUEST_STATUS", "Only rejected requests can be resubmitted", 409);
    }
    const alreadyResubmitted = await hasResubmittedRequest(connection, previousRequestId);
    if (alreadyResubmitted) {
      throw new BuildingServiceError("REQUEST_ALREADY_RESUBMITTED", "This request has already been resubmitted", 409);
    }
    const duplicates = await detectPotentialDuplicates(input, previousRequestId, connection);
    const newRequestId = await createBuildingRequest(connection, userId, input, previousRequestId);
    await createAuditLog(connection, {
      actorUserId: userId,
      action: "BUILDING_REQUEST_RESUBMITTED",
      entityType: "BUILDING_REQUEST",
      entityId: newRequestId,
      metadata: {
        previous_request_id: previousRequestId,
        previous_status: "REJECTED",
        new_status: "PENDING",
        hasPotentialDuplicates:
          duplicates.hasPotentialDuplicates,
        existingBuildingsCount:
          duplicates.existingBuildings.length,
        pendingRequestsCount:
          duplicates.pendingRequests.length,
      },
    });
    const newRequest = await getBuildingRequestForResponse(connection, newRequestId, userId);
    if (!newRequest) {
      throw new Error("Failed to retrieve resubmitted request");
    }
    return newRequest;
  });
}
export async function listMyBuildings(userId: string): Promise<MyBuilding[]> {
  return getMyBuildings(userId);
}