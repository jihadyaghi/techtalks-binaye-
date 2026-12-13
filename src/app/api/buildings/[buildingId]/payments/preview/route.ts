// POST /api/buildings/:buildingId/payments/preview { apartmentId, amountCents, paymentDate, allocationMode, allocations? }
// -> proposed allocations and projected balance. Nothing is saved.
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { requirePaymentUserId } from "@/lib/payments/current-user";
import { previewPayment } from "@/lib/payments/service";

type Ctx = { params: Promise<{ buildingId: string }> };

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    const userId = await requirePaymentUserId();
    return jsonOk(await previewPayment(buildingId, userId, await readJson(request)));
  } catch (error) {
    return jsonError(error);
  }
}
