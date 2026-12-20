// GET /api/buildings/:buildingId/payments/:paymentId -> payment details, allocations, linked reversals
// PUT / PATCH / DELETE -> 405: payments are never edited or deleted (PAY-13). Use reject or reverse.
import { jsonError, jsonOk } from "@/lib/http";
import { requirePaymentUserId } from "@/lib/payments/current-user";
import { getPaymentDetail, refuseModification } from "@/lib/payments/service";

type Ctx = { params: Promise<{ buildingId: string; paymentId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { buildingId, paymentId } = await params;
    const userId = await requirePaymentUserId();
    return jsonOk(await getPaymentDetail(buildingId, paymentId, userId));
  } catch (error) {
    return jsonError(error);
  }
}

async function refuse() {
  try {
    await requirePaymentUserId();
    refuseModification();
  } catch (error) {
    return jsonError(error);
  }
}

export const PUT = refuse;
export const PATCH = refuse;
export const DELETE = refuse;
