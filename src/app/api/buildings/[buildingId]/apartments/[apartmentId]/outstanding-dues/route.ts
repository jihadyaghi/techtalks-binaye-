// GET /api/buildings/:buildingId/apartments/:apartmentId/outstanding-dues
// -> issued dues with confirmed paid / remaining amounts, balance or credit, and payable amount.
import { jsonError, jsonOk } from "@/lib/http";
import { requirePaymentUserId } from "@/lib/payments/current-user";
import { getOutstandingDues } from "@/lib/payments/service";

type Ctx = { params: Promise<{ buildingId: string; apartmentId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { buildingId, apartmentId } = await params;
    const userId = await requirePaymentUserId();
    return jsonOk(await getOutstandingDues(buildingId, apartmentId, userId));
  } catch (error) {
    return jsonError(error);
  }
}
