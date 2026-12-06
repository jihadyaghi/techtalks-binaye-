import {authorizeBuildingUser} from "@/lib/buildings/authorization";
import {listAllBuildingRequests} from "@/lib/buildings/admin-service";
import {buildingRequestFilterSchema} from "@/lib/buildings/validation";
import {apiSuccess,apiError} from "@/lib/api/responses";
import {handleBuildingApiError} from "@/lib/buildings/error-handler";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const access = await authorizeBuildingUser(true);
    if (!access.authorized) {
      return apiError(access.code,access.message, access.status);
    }
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") ?? "ALL";
    const validation = buildingRequestFilterSchema.safeParse(status);
    if (!validation.success) {
      return apiError("INVALID_STATUS_FILTER", "Invalid building request status filter", 400);
    }
    const requests = await listAllBuildingRequests(validation.data);
    return apiSuccess("Building requests retrieved successfully", requests);
  } 
  catch (error) {
    return handleBuildingApiError(error, "GET /api/admin/building-requests failed");
  }
}