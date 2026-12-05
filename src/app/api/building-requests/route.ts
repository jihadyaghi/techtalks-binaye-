import {authorizeBuildingUser} from "@/lib/buildings/authorization";
import {submitBuildingRequest,listMyBuildingRequests} from "@/lib/buildings/service";
import {createBuildingRequestSchema} from "@/lib/buildings/validation";
import {apiSuccess,apiError} from "@/lib/api/responses";
import {validationError} from "@/lib/api/validation";
import {parseJsonBody} from "@/lib/api/request";
import {handleBuildingApiError} from "@/lib/buildings/error-handler";

export const runtime = "nodejs";
export async function GET() {
  try {
    const access = await authorizeBuildingUser();
    if (!access.authorized) {
      return apiError(
        access.code,
        access.message,
        access.status
      );
    }
    const requests = await listMyBuildingRequests(access.userId);
    return apiSuccess("Building requests retrieved successfully", requests);
  } 
  catch (error) {
    return handleBuildingApiError(error, "GET /api/building-requests failed");
  }
}
export async function POST(request: Request) {
  try {
    const access = await authorizeBuildingUser();
    if (!access.authorized) {
      return apiError(access.code, access.message, access.status);
    }
    const body = await parseJsonBody(request);
    if (!body.success) {
      return body.response;
    }
    const validation = createBuildingRequestSchema.safeParse(body.data);
    if (!validation.success) {
      return validationError("Invalid building information", validation.error.issues);
    }
    const result = await submitBuildingRequest(access.userId, validation.data);
    return apiSuccess("Building request submitted successfully", result, 201);
  } 
  catch (error) {
    return handleBuildingApiError(error, "POST /api/building-requests failed");
  }
}