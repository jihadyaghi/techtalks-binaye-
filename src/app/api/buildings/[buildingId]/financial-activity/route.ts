import {jsonError,jsonOk,requirePathId} from "@/lib/http";
import {getBuildingFinancialActivity} from "@/lib/financial/activity-service";
import {parseFinancialActivityFilters} from "@/lib/financial/validation";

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
    const filters = parseFinancialActivityFilters(url.searchParams);
    const activity = await getBuildingFinancialActivity(buildingId,filters);
    return jsonOk(activity);
  } 
  catch (error) {
    return jsonError(error);
  }
}