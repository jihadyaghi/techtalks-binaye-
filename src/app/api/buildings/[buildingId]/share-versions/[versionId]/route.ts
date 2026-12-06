// GET   /api/buildings/:buildingId/share-versions/:versionId                           -> version with items and total
// PATCH /api/buildings/:buildingId/share-versions/:versionId  { effectiveMonth }       -> change a draft's month
import { requireUserId } from "@/lib/shares/current-user";
import { getVersion, updateDraftMonth } from "@/lib/shares/service";
import { jsonError, jsonOk, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string; versionId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { buildingId, versionId } = await params;
    const userId = await requireUserId();
    return jsonOk(await getVersion(buildingId, versionId, userId));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { buildingId, versionId } = await params;
    const userId = await requireUserId();
    const body = (await readJson(request)) as { effectiveMonth?: unknown } | null;
    return jsonOk(await updateDraftMonth(buildingId, versionId, userId, body?.effectiveMonth));
  } catch (error) {
    return jsonError(error);
  }
}
