// GET /api/buildings/:buildingId/dues/:batchId -> one dues run with its expenses and apartment amounts
import { requireApiUser } from "@/lib/buildings/access";
import { getDuesBatch } from "@/lib/dues/service";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string; batchId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { buildingId, batchId } = await params;
    const user = await requireApiUser();
    return jsonOk(await getDuesBatch(buildingId, batchId, user.id));
  } catch (error) {
    return jsonError(error);
  }
}
