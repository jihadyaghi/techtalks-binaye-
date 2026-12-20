// GET /api/buildings/:buildingId/apartments/:apartmentId/dues -> ISSUED dues of one apartment
// For Payment Management (BIN-18) and Apartment Statements (BIN-19). Admin or Treasurer.
import { requireApiUser } from "@/lib/buildings/access";
import { getIssuedDuesForApartment } from "@/lib/dues/payments";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string; apartmentId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { buildingId, apartmentId } = await params;
    const user = await requireApiUser();
    return jsonOk(await getIssuedDuesForApartment(buildingId, apartmentId, user.id));
  } catch (error) {
    return jsonError(error);
  }
}
