// GET /api/buildings/:buildingId/dues/preview?month=YYYY-MM
// What a dues run for that month would contain right now. Saves nothing.
import { requireApiUser } from "@/lib/buildings/access";
import { previewDues } from "@/lib/dues/service";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string }> };

export async function GET(request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    const user = await requireApiUser();
    const month = new URL(request.url).searchParams.get("month");
    return jsonOk(await previewDues(buildingId, user.id, month));
  } catch (error) {
    return jsonError(error);
  }
}
