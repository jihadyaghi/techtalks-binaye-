import {authorizeBuildingUser} from "@/lib/buildings/authorization";
import {rejectBuildingRequestByAdmin} from "@/lib/buildings/admin-service";
import {buildingRequestIdSchema,rejectBuildingRequestSchema} from "@/lib/buildings/validation";
import {apiSuccess,apiError} from "@/lib/api/responses";
import {parseJsonBody} from "@/lib/api/request";
import {validationError} from "@/lib/api/validation";
import {handleBuildingApiError} from "@/lib/buildings/error-handler";

export const runtime = "nodejs";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await authorizeBuildingUser(true);
    if (!access.authorized) {
      return apiError(access.code, access.message, access.status);
    }
    const { id } = await params;
    const idValidation = buildingRequestIdSchema.safeParse(id);
    if (!idValidation.success) {
      return apiError("INVALID_REQUEST_ID", "Invalid building request ID", 400);
    }
    const body = await parseJsonBody(request);
    if (!body.success) {
      return body.response;
    }
    const validation = rejectBuildingRequestSchema.safeParse(body.data);
    if (!validation.success) {
      return validationError("Invalid rejection reason", validation.error.issues);
    }
    const rejectedRequest = await rejectBuildingRequestByAdmin(idValidation.data, access.userId, validation.data.rejection_reason);
    return apiSuccess("Building request rejected successfully", rejectedRequest);
  } 
  catch (error) {
    return handleBuildingApiError(error, "POST building request rejection failed");
  }
}