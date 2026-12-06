import { authorizeBuildingUser } from "@/lib/buildings/authorization";
import {apiSuccess,apiError} from "@/lib/api/responses";
import { parseJsonBody } from "@/lib/api/request";
import { validationError } from "@/lib/api/validation";
import {buildingIdSchema,apartmentIdSchema,updateApartmentSchema} from "@/lib/apartments/validation";
import {getApartmentDetails,updateApartment} from "@/lib/apartments/service";
import {handleApartmentApiError} from "@/lib/apartments/error-handler";

export const runtime = "nodejs";
interface RouteContext {
  params: Promise<{buildingId: string;apartmentId: string;}>;
}
export async function GET(request: Request,context: RouteContext) {
  try {
    const access = await authorizeBuildingUser();
    if (!access.authorized) {
      return apiError(access.code,access.message,access.status);
    }
    const { buildingId, apartmentId } = await context.params;
    const parsedBuildingId = buildingIdSchema.safeParse(buildingId);
    const parsedApartmentId = apartmentIdSchema.safeParse(apartmentId);
    if (!parsedBuildingId.success) {
      return apiError("INVALID_BUILDING_ID", "Invalid building ID", 400);
    }
    if (!parsedApartmentId.success) {
      return apiError( "INVALID_APARTMENT_ID", "Invalid apartment ID", 400);
    }
    const apartment = await getApartmentDetails(access.userId,parsedBuildingId.data,parsedApartmentId.data);
    return apiSuccess("Apartment retrieved successfully", apartment);
  } 
  catch (error) {
    return handleApartmentApiError(error, "GET apartment details failed");
  }
}
export async function PATCH(request: Request,context: RouteContext) {
  try {
    const access = await authorizeBuildingUser();
    if (!access.authorized) {
      return apiError(access.code,access.message,access.status);
    }
    const { buildingId, apartmentId } = await context.params;
    const parsedBuildingId = buildingIdSchema.safeParse(buildingId);
    const parsedApartmentId = apartmentIdSchema.safeParse(apartmentId);
    if (!parsedBuildingId.success) {
      return apiError("INVALID_BUILDING_ID", "Invalid building ID", 400);
    }
    if (!parsedApartmentId.success) {
      return apiError("INVALID_APARTMENT_ID", "Invalid apartment ID", 400);
    }
    const body = await parseJsonBody(request);
    if (!body.success) {
      return body.response;
    }
    const parsed = updateApartmentSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationError("Invalid apartment data", parsed.error.issues);
    }
    const apartment = await updateApartment(
      access.userId,
      parsedBuildingId.data,
      parsedApartmentId.data,
      parsed.data
    );
    return apiSuccess("Apartment updated successfully", apartment);
  } 
  catch (error) {
    return handleApartmentApiError(error, "PATCH apartment failed");
  }
}