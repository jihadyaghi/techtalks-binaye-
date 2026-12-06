// PUT /api/buildings/:buildingId/share-versions/:versionId/items  { items: [{ apartmentId, percentage }] }
// Replaces a draft's apartment shares and returns the updated draft.
import { requireUserId } from "@/lib/shares/current-user";
import { saveDraftItems } from "@/lib/shares/service";
import { jsonError, jsonOk, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string; versionId: string }> };

export async function PUT(request: Request, { params }: Ctx) {
  try {
    const { buildingId, versionId } = await params;
    const userId = await requireUserId();
    const body = (await readJson(request)) as { items?: unknown } | null;
    return jsonOk(await saveDraftItems(buildingId, versionId, userId, body?.items));
  } catch (error) {
    return jsonError(error);
  }
}
