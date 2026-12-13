// POST /api/buildings/:buildingId/dues/:batchId/issue -> Building Admin issues a DRAFT (final, immutable)
import { requireApiUser } from "@/lib/buildings/access";
import { issueDuesBatch } from "@/lib/dues/service";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string; batchId: string }> };

export async function POST(_request: Request, { params }: Ctx) {
  try {
    const { buildingId, batchId } = await params;
    const user = await requireApiUser();
    return jsonOk(await issueDuesBatch(buildingId, batchId, user.id), 200, "Dues issued.");
  } catch (error) {
    return jsonError(error);
  }
}
