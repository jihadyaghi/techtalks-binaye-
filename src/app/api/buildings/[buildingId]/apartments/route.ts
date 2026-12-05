// GET  /api/buildings/:buildingId/apartments  -> apartments of the building (admins, treasurers)
// POST /api/buildings/:buildingId/apartments  -> create an apartment (building admins)
import { createApartment, listApartments } from "@/lib/apartments/service";
import { validateApartment } from "@/lib/apartments/validation";
import { requireApiUser } from "@/lib/buildings/access";
import { HttpError, jsonError, jsonOk, readJson, requirePathId } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const buildingId = requirePathId((await params).buildingId, "Building");
    const user = await requireApiUser();
    return jsonOk(await listApartments(user.id, buildingId));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Ctx) {
  try {
    const buildingId = requirePathId((await params).buildingId, "Building");
    const user = await requireApiUser();
    const parsed = validateApartment(await readJson(request));
    if (!parsed.ok) throw new HttpError(422, "Please fix the highlighted fields.", "VALIDATION_ERROR", undefined, parsed.errors);
    return jsonOk(await createApartment(user.id, buildingId, parsed.value), 201, "Apartment created.");
  } catch (error) {
    return jsonError(error);
  }
}
