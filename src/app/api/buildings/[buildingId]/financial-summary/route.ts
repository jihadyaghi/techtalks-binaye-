import {jsonError,jsonOk,requirePathId} from "@/lib/http";
import {parseFinancialPeriod} from "@/lib/financial/validation";
import {getBuildingFinancialSummary} from "@/lib/financial/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = {
  params: Promise<{
    buildingId: string;
  }>;
};
export async function GET(request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    requirePathId(buildingId,"Building");
    const searchParams = new URL(request.url).searchParams;
    const period = parseFinancialPeriod(searchParams);
    const summary = await getBuildingFinancialSummary(buildingId,period);
    return jsonOk(summary);
  } 
  catch (error) {
    return jsonError(error);
  }
}