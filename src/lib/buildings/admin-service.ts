import "server-only";
import {getAllBuildingRequests, getAdminBuildingRequestById} from "./repository";
import { detectPotentialDuplicates } from "./duplicates";
import type { AdminBuildingRequest,AdminBuildingRequestDetails,BuildingRequestFilter} from "./types";
import { createAuditLog } from "@/lib/audit";
import { BuildingServiceError } from "./errors";
import {getBuildingRequestForUpdate,rejectBuildingRequest,} from "./repository";
import type { RowDataPacket } from "mysql2/promise";
import type { BuildingRequest } from "./types";
import {withTransaction, NamedLockTimeoutError} from "@/lib/database/transaction";

import { BUILDING_WORKFLOW_LOCK } from "./locks";
import {createDuplicateReviewToken} from "./duplicate-review";

export async function listAllBuildingRequests(status: BuildingRequestFilter = "ALL"): Promise<AdminBuildingRequest[]> {
  return getAllBuildingRequests(status);
}
export async function getAdminBuildingRequestDetails(requestId: string): Promise<AdminBuildingRequestDetails | null> {
  const request = await getAdminBuildingRequestById(requestId);
  if (!request) {
    return null;
  }
  const duplicates = await detectPotentialDuplicates(request, request.id);
  const duplicateReviewToken = createDuplicateReviewToken(request.id, duplicates);
  return {
    request,
    duplicates: {
      ...duplicates,
      duplicateReviewToken,
    },
  };
}
export async function rejectBuildingRequestByAdmin(requestId: string, adminId: string, rejectionReason: string): Promise<BuildingRequest> {
  try{
    return withTransaction(async (connection) => {
    const [admins] = await connection.execute<(RowDataPacket & {is_active: number; is_platform_admin: number;})[]>(
      `SELECT is_active, is_platform_admin
       FROM users
       WHERE id = ?
       FOR UPDATE`,
      [adminId]
    );
    const admin = admins[0];
    if (!admin || admin.is_active !== 1 || admin.is_platform_admin !== 1) {
      throw new BuildingServiceError("FORBIDDEN", "Platform administrator access is required", 403);
    }
    const request = await getBuildingRequestForUpdate(connection, requestId);
    if (!request) {
      throw new BuildingServiceError("REQUEST_NOT_FOUND", "Building request not found", 404);
    }
    if (request.status !== "PENDING") {
      throw new BuildingServiceError("INVALID_REQUEST_STATUS", "Only pending requests can be rejected", 409);
    }
    const updated = await rejectBuildingRequest(connection, requestId, adminId, rejectionReason);
    if (!updated) {
      throw new BuildingServiceError("INVALID_REQUEST_STATUS", "Building request could not be rejected", 409);
    }
    await createAuditLog(connection, {
      actorUserId: adminId,
      action: "BUILDING_REQUEST_REJECTED",
      entityType: "BUILDING_REQUEST",
      entityId: requestId,
      metadata: {
        previous_status: "PENDING",
        new_status: "REJECTED",
        rejection_reason: rejectionReason,
      },
    });
    const updatedRequest = await getBuildingRequestForUpdate(connection, requestId);
    if (!updatedRequest) {
      throw new Error("Failed to retrieve rejected request");
    }
      return updatedRequest;
    }, {
      lock: BUILDING_WORKFLOW_LOCK,
    });
  } 
  catch (error) {
    if (error instanceof NamedLockTimeoutError) {
      throw new BuildingServiceError("APPROVAL_BUSY", "Another building workflow operation is in progress. Please retry.", 409);
    }
    throw error;
  }
 
}