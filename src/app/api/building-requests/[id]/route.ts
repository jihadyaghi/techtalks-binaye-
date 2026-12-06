import {authorizeBuildingUser} from "@/lib/buildings/authorization";
import {getMyBuildingRequest} from "@/lib/buildings/service";
import {buildingRequestIdSchema} from "@/lib/buildings/validation";
import {apiSuccess,apiError} from "@/lib/api/responses";
import {handleBuildingApiError} from "@/lib/buildings/error-handler";

export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await authorizeBuildingUser();
    if (!access.authorized) {
      return apiError(access.code, access.message, access.status);
    }
    const { id } = await params;
    const validation = buildingRequestIdSchema.safeParse(id);
    if (!validation.success) {
      return apiError("INVALID_REQUEST_ID", "Invalid building request ID", 400);
    }
    const request = await getMyBuildingRequest(access.userId, validation.data);
    if (!request) {
      return apiError("REQUEST_NOT_FOUND", "Building request not found", 404);
    }
    return apiSuccess("Building request retrieved successfully", request);
  } 
  catch (error) {
    return handleBuildingApiError(error, "GET /api/building-requests/[id] failed");
  }
}