
import "server-only";
import { createAuditLog } from "@/lib/audit";
import {withTransaction,NamedLockTimeoutError} from "@/lib/database/transaction";
import type { RowDataPacket } from "mysql2/promise";
import {getBuildingRequestForUpdate,createApprovedBuilding,createBuildingMembership,assignBuildingAdminRole,markRequestAsApproved} from "./repository";
import {createDefaultExpenseCategories,DEFAULT_EXPENSE_CATEGORIES} from "./categories";
import { detectPotentialDuplicates } from "./duplicates";
import { BuildingServiceError } from "./errors";
import type { BuildingRequest } from "./types";
import {createDuplicateReviewToken} from "./duplicate-review";
import { BUILDING_WORKFLOW_LOCK } from "./locks";

interface ApprovalOptions {
  confirm_duplicates: boolean;
  duplicate_review_reason?: string;
  duplicate_review_token: string;
}

interface ApprovalResult {
  request: BuildingRequest;
  buildingId: string;
  membershipId: string;
}
export async function approveBuildingRequest(requestId: string,adminId: string,options: ApprovalOptions): Promise<ApprovalResult> {
  try {
    return await withTransaction(
      async (connection) => {
        const [admins] = await connection.execute<
          (RowDataPacket & {
            is_active: number;
            is_platform_admin: number;
          })[]
        >(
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
          throw new BuildingServiceError("INVALID_REQUEST_STATUS", "Only pending requests can be approved", 409);
        }
        const [requesters] = await connection.execute<
          (RowDataPacket & {
            is_active: number;
          })[]
        >(
          `SELECT is_active
           FROM users
           WHERE id = ?
           FOR UPDATE`,
          [request.requested_by]
        );

        if (requesters[0]?.is_active !== 1) {
          throw new BuildingServiceError(
            "REQUESTER_INACTIVE",
            "The requester account is inactive",
            409
          );
        }
        const duplicates = await detectPotentialDuplicates(request,requestId,connection);
        const currentReviewToken = createDuplicateReviewToken(requestId,duplicates);
        if (options.duplicate_review_token !== currentReviewToken) {
          throw new BuildingServiceError("DUPLICATE_REVIEW_CHANGED", "Potential duplicate information has changed. Refresh the request and review the latest results before approving.", 409);
        }
        if (duplicates.hasPotentialDuplicates && (!options.confirm_duplicates || !options.duplicate_review_reason?.trim())) {
          throw new BuildingServiceError("POTENTIAL_DUPLICATE", "Potential duplicates must be reviewed before approval", 409);
        }
        const buildingId = await createApprovedBuilding(connection, request);
        const membershipId = await createBuildingMembership(connection, buildingId, request.requested_by);
        await assignBuildingAdminRole(connection, membershipId);
        await createDefaultExpenseCategories(connection, buildingId);
        const updated = await markRequestAsApproved(connection, requestId, adminId, buildingId);
        if (!updated) {
          throw new BuildingServiceError("INVALID_REQUEST_STATUS", "Building request could not be approved", 409);
        }
        await createAuditLog(connection, {
          actorUserId: adminId,
          buildingId,
          action: "BUILDING_CREATED",
          entityType: "BUILDING",
          entityId: buildingId,
          metadata: {
            request_id: requestId,
            requested_by: request.requested_by,
          },
        });
        await createAuditLog(connection, {
          actorUserId: adminId,
          buildingId,
          action: "BUILDING_ADMIN_ASSIGNED",
          entityType: "BUILDING_MEMBERSHIP",
          entityId: membershipId,
          metadata: {
            user_id: request.requested_by,
            role: "BUILDING_ADMIN",
          },
        });
        await createAuditLog(connection, {
          actorUserId: adminId,
          buildingId,
          action: "DEFAULT_CATEGORIES_CREATED",
          entityType: "BUILDING",
          entityId: buildingId,
          metadata: {
            categories_count:
              DEFAULT_EXPENSE_CATEGORIES.length,
            categories: DEFAULT_EXPENSE_CATEGORIES,
          },
        });
        await createAuditLog(connection, {
          actorUserId: adminId,
          buildingId,
          action: "BUILDING_REQUEST_APPROVED",
          entityType: "BUILDING_REQUEST",
          entityId: requestId,
          metadata: {
            previous_status: "PENDING",
            new_status: "APPROVED",
            building_id: buildingId,
            membership_id: membershipId,
            hasPotentialDuplicates: duplicates.hasPotentialDuplicates,
            duplicates_confirmed: duplicates.hasPotentialDuplicates && options.confirm_duplicates,
            duplicate_review_reason: options.duplicate_review_reason ?? null,
            duplicate_review_token: currentReviewToken,
            existing_building_ids: duplicates.existingBuildings.map((building) => building.id),
            pending_request_ids: duplicates.pendingRequests.map((request) => request.id),
          },
        });
        const approvedRequest = await getBuildingRequestForUpdate(connection, requestId);
        if (!approvedRequest) {
          throw new Error("Failed to retrieve approved request");
        }
        return {
          request: approvedRequest,
          buildingId,
          membershipId,
        };
      },
      {
        lock: BUILDING_WORKFLOW_LOCK
      }
    );
  } 
  catch (error) {
    if (error instanceof NamedLockTimeoutError) {
      throw new BuildingServiceError("APPROVAL_BUSY", "Another building workflow operation is in progress. Please retry.", 409);
    }
    throw error;
  }
}
