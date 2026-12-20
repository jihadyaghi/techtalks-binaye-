import {jsonError,jsonOk,requirePathId} from "@/lib/http";
import {getResidentFinancialSummary} from "@/lib/financial/resident-service";
import {parseOptionalApartmentId} from "@/lib/financial/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type RouteContext = {
  params: Promise<{buildingId: string;}>;
};
export async function GET(request: Request,context: RouteContext) {
  try {
    const { buildingId } = await context.params;
    requirePathId(buildingId, "Building");
    const url = new URL(request.url);
    const apartmentId = parseOptionalApartmentId(url.searchParams);
    const summary = await getResidentFinancialSummary(buildingId,apartmentId);
    return jsonOk(summary);
  } 
  catch (error) {
    return jsonError(error);
  }
}