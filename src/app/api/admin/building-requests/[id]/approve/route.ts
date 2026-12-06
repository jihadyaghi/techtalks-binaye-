import {authorizeBuildingUser} from "@/lib/buildings/authorization";
import {approveBuildingRequest} from "@/lib/buildings/approval";
import {buildingRequestIdSchema,approveBuildingRequestSchema} from "@/lib/buildings/validation";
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

    const validation = approveBuildingRequestSchema.safeParse(body.data);
    if (!validation.success) {
      return validationError("Invalid approval information", validation.error.issues);
    }
    const result = await approveBuildingRequest(idValidation.data, access.userId, validation.data);
    return apiSuccess("Building request approved successfully", result);
  } 
  catch (error) {
    return handleBuildingApiError(error, "POST building request approval failed");
  }
}