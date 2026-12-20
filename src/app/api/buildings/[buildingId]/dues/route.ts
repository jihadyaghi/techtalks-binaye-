// GET  /api/buildings/:buildingId/dues?month=YYYY-MM  -> dues runs (Admin, Treasurer) + what the caller may do
// POST /api/buildings/:buildingId/dues                -> Treasurer creates a DRAFT run (201)
//      { month: "YYYY-MM", dueDate: "YYYY-MM-DD", notes?: string, expectedExpenseIds?: string[] }
import { requireApiUser } from "@/lib/buildings/access";
import { createDuesDraft, listDuesBatches } from "@/lib/dues/service";
import { jsonError, jsonOk, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string }> };

export async function GET(request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    const user = await requireApiUser();
    const month = new URL(request.url).searchParams.get("month");
    return jsonOk(await listDuesBatches(buildingId, user.id, month));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { buildingId } = await params;
    const user = await requireApiUser();
    const body = await readJson(request);
    return jsonOk(await createDuesDraft(buildingId, user.id, body), 201, "Dues draft created.");
  } catch (error) {
    return jsonError(error);
  }
}
