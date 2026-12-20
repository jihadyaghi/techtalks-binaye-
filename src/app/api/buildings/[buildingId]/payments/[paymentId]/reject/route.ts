// POST /api/buildings/:buildingId/payments/:paymentId/reject { reason } -> rejects a pending payment or reversal
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { requirePaymentUserId } from "@/lib/payments/current-user";
import { rejectPayment } from "@/lib/payments/service";

type Ctx = { params: Promise<{ buildingId: string; paymentId: string }> };

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { buildingId, paymentId } = await params;
    const userId = await requirePaymentUserId();
    return jsonOk(await rejectPayment(buildingId, paymentId, userId, await readJson(request)), 200, "Rejected.");
  } catch (error) {
    return jsonError(error);
  }
}
