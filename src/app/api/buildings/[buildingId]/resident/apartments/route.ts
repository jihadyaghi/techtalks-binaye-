import {jsonError,jsonOk,requirePathId} from "@/lib/http";
import {getResidentApartments} from "@/lib/financial/resident-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type RouteContext = {
  params: Promise<{buildingId: string;}>;
};
export async function GET(_request: Request,context: RouteContext) {
  try {
    const { buildingId } = await context.params;
    requirePathId(buildingId, "Building");
    const apartments = await getResidentApartments(buildingId);
    return jsonOk({apartments,});
  } 
  catch (error) {
    return jsonError(error);
  }
}