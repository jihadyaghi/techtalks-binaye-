import {authorizeBuildingUser} from "@/lib/buildings/authorization";
import {resubmitBuildingRequest} from "@/lib/buildings/service";
import {buildingRequestIdSchema,createBuildingRequestSchema} from "@/lib/buildings/validation";
import {apiSuccess,apiError} from "@/lib/api/responses";
import {validationError} from "@/lib/api/validation";
import {parseJsonBody} from "@/lib/api/request";
import {handleBuildingApiError} from "@/lib/buildings/error-handler";

export const runtime = "nodejs";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await authorizeBuildingUser();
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

    const validation = createBuildingRequestSchema.safeParse(body.data);
    if (!validation.success) {
      return validationError("Invalid building information", validation.error.issues);
    }
    const newRequest = await resubmitBuildingRequest(access.userId, idValidation.data, validation.data);
    return apiSuccess("Building request resubmitted successfully", newRequest, 201);
  } 
  catch (error) {
    return handleBuildingApiError(error, "POST building request resubmission failed");
  }
}