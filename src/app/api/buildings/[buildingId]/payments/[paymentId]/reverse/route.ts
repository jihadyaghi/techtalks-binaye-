// POST /api/buildings/:buildingId/payments/:paymentId/reverse { reason, idempotencyKey? }
// -> linked PENDING full reversal of an approved payment (201). Approve/reject it with the normal endpoints.
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { requirePaymentUserId } from "@/lib/payments/current-user";
import { requestReversal } from "@/lib/payments/service";

type Ctx = { params: Promise<{ buildingId: string; paymentId: string }> };

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { buildingId, paymentId } = await params;
    const userId = await requirePaymentUserId();
    const result = await requestReversal(buildingId, paymentId, userId, await readJson(request));
    return jsonOk(result.payment, result.replayed ? 200 : 201, "Reversal requested and waiting for approval.");
  } catch (error) {
    return jsonError(error);
  }
}
