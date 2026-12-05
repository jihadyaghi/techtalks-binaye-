// POST /api/buildings/:buildingId/share-versions/:versionId/approve  -> approve a draft (building admins)
import { requireUserId } from "@/lib/shares/current-user";
import { approveVersion } from "@/lib/shares/service";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string; versionId: string }> };

export async function POST(_request: Request, { params }: Ctx) {
  try {
    const { buildingId, versionId } = await params;
    const userId = await requireUserId();
    return jsonOk(await approveVersion(buildingId, versionId, userId));
  } catch (error) {
    return jsonError(error);
  }
}
