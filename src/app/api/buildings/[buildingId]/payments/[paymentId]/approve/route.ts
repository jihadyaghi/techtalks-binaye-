// POST /api/buildings/:buildingId/payments/:paymentId/approve { confirm: true, selfApprovalReason? }
// Approves a pending payment or reversal (Building Admins). 409 when the outstanding balance changed.
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { requirePaymentUserId } from "@/lib/payments/current-user";
import { approvePayment } from "@/lib/payments/service";

type Ctx = { params: Promise<{ buildingId: string; paymentId: string }> };

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { buildingId, paymentId } = await params;
    const userId = await requirePaymentUserId();
    return jsonOk(await approvePayment(buildingId, paymentId, userId, await readJson(request)), 200, "Approved.");
  } catch (error) {
    return jsonError(error);
  }
}
