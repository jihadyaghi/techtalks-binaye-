// POST /api/buildings/:buildingId/share-versions  { effectiveMonth: "YYYY-MM" } -> create a draft (201)
// GET  /api/buildings/:buildingId/share-versions                                -> list versions
import { requireUserId } from "@/lib/shares/current-user";
import { createDraft, listVersions } from "@/lib/shares/service";
import { jsonError, jsonOk, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    const userId = await requireUserId();
    return jsonOk(await listVersions(buildingId, userId));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    const userId = await requireUserId();
    const body = (await readJson(request)) as { effectiveMonth?: unknown } | null;
    return jsonOk(await createDraft(buildingId, userId, body?.effectiveMonth), 201);
  } catch (error) {
    return jsonError(error);
  }
}
