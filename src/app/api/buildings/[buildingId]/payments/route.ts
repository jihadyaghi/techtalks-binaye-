// GET  /api/buildings/:buildingId/payments?apartmentId&status&entryType&dateFrom&dateTo&page&pageSize -> list
// POST /api/buildings/:buildingId/payments { apartmentId, amountCents, paymentDate, paymentMethod: "CASH",
//        notes?, allocationMode: "FIFO" | "MANUAL", allocations?, idempotencyKey } -> PENDING payment (201)
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { requirePaymentUserId } from "@/lib/payments/current-user";
import { listPayments, recordPayment } from "@/lib/payments/service";

type Ctx = { params: Promise<{ buildingId: string }> };

export async function GET(request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    const userId = await requirePaymentUserId();
    return jsonOk(await listPayments(buildingId, userId, new URL(request.url).searchParams));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    const userId = await requirePaymentUserId();
    const result = await recordPayment(buildingId, userId, await readJson(request));
    return jsonOk(result.payment, result.replayed ? 200 : 201, result.replayed ? "This payment was already recorded." : "Payment recorded and waiting for approval.");
  } catch (error) {
    return jsonError(error);
  }
}
