// GET /api/buildings/:buildingId/shares/applicable?month=YYYY-MM
// The latest APPROVED version effective on or before that month. Drafts are never used.
import { requireUserId } from "@/lib/shares/current-user";
import { getApplicableShares } from "@/lib/shares/service";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string }> };

export async function GET(request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    const userId = await requireUserId();
    const month = new URL(request.url).searchParams.get("month");
    const version = await getApplicableShares(buildingId, month, userId);
    if (!version) return jsonOk(null, 200, `No approved share distribution applies to ${month}.`);
    return jsonOk(version);
  } catch (error) {
    return jsonError(error);
  }
}
