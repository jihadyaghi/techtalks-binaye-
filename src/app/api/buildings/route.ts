import {authorizeBuildingUser} from "@/lib/buildings/authorization";
import {listMyBuildings} from "@/lib/buildings/service";
import {apiSuccess,apiError} from "@/lib/api/responses";
import {handleBuildingApiError} from "@/lib/buildings/error-handler";

export const runtime = "nodejs";
export async function GET() {
  try {
    const access = await authorizeBuildingUser();
    if (!access.authorized) {
      return apiError(access.code, access.message, access.status);
    }
    const buildings = await listMyBuildings(access.userId);
    return apiSuccess("Buildings retrieved successfully", buildings);
  } 
  catch (error) {
    return handleBuildingApiError(error, "GET /api/buildings failed");
  }
}