import {jsonError,jsonOk,requirePathId} from "@/lib/http";
import {getApartmentStatement,parseStatementFilters} from "@/lib/statements/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = {
  params: Promise<{
    buildingId: string;
    apartmentId: string;
  }>;
};
export async function GET(request: Request, { params }: Ctx) {
  try {
    const {buildingId,apartmentId} = await params;
    requirePathId(buildingId, "Building");
    requirePathId(apartmentId, "Apartment");
    const searchParams = new URL(request.url).searchParams;
    const filters = parseStatementFilters(searchParams);
    const statement = await getApartmentStatement(
        buildingId,
        apartmentId,
        filters
      );
    return jsonOk(statement);
  } 
  catch (error) {
    return jsonError(error);
  }
}