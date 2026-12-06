import { authorizeBuildingUser } from "@/lib/buildings/authorization";
import {apiSuccess,apiError} from "@/lib/api/responses";
import { parseJsonBody } from "@/lib/api/request";
import { validationError } from "@/lib/api/validation";
import {buildingIdSchema,createApartmentSchema} from "@/lib/apartments/validation";
import {createApartment,listApartments} from "@/lib/apartments/service";
import {handleApartmentApiError} from "@/lib/apartments/error-handler";

export const runtime = "nodejs";
interface RouteContext {
  params: Promise<{buildingId: string;}>;
}
export async function GET(request: Request, context: RouteContext) {
  try {
    const access = await authorizeBuildingUser();
    if (!access.authorized) {
      return apiError(access.code, access.message, access.status);
    }
    const { buildingId } = await context.params;
    const parsedId = buildingIdSchema.safeParse(buildingId);
    if (!parsedId.success) {
      return apiError("INVALID_BUILDING_ID", "Invalid building ID", 400);
    }
    const apartments = await listApartments(access.userId, parsedId.data);
    return apiSuccess("Apartments retrieved successfully", apartments);
  } 
  catch (error) {
    return handleApartmentApiError(error, "GET /api/buildings/[buildingId]/apartments failed");
  }
}
export async function POST(request: Request,context: RouteContext) {
  try {
    const access = await authorizeBuildingUser();
    if (!access.authorized) {
      return apiError(access.code,access.message,access.status);
    }
    const { buildingId } = await context.params;
    const parsedId = buildingIdSchema.safeParse(buildingId);
    if (!parsedId.success) {
      return apiError("INVALID_BUILDING_ID", "Invalid building ID", 400);
    }
    const body = await parseJsonBody(request);
    if (!body.success) {
      return body.response;
    }

    const parsed = createApartmentSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationError("Invalid apartment data", parsed.error.issues);
    }
    const apartment = await createApartment(access.userId, parsedId.data, parsed.data);
    return apiSuccess("Apartment created successfully", apartment, 201);
  } 
  catch (error) {
    return handleApartmentApiError(error, "POST /api/buildings/[buildingId]/apartments failed");
  }
}