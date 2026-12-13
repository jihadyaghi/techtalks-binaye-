// POST /api/buildings/:buildingId/dues/:batchId/reject { reason } -> Building Admin rejects a DRAFT
// The draft's expenses become billable again.
import { requireApiUser } from "@/lib/buildings/access";
import { rejectDuesBatch } from "@/lib/dues/service";
import { jsonError, jsonOk, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string; batchId: string }> };

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { buildingId, batchId } = await params;
    const user = await requireApiUser();
    const body = await readJson(request);
    return jsonOk(await rejectDuesBatch(buildingId, batchId, user.id, body), 200, "Dues draft rejected.");
  } catch (error) {
    return jsonError(error);
  }
}
