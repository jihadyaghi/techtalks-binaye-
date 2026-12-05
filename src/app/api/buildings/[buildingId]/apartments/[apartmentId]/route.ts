// GET   /api/buildings/:buildingId/apartments/:apartmentId  -> apartment details (admins, treasurers)
// PATCH /api/buildings/:buildingId/apartments/:apartmentId  -> update editable fields (building admins)
// There is no DELETE: set the financial status to ARCHIVED instead, so history is kept.
import { getApartment, updateApartment } from "@/lib/apartments/service";
import { validateApartment } from "@/lib/apartments/validation";
import { requireApiUser } from "@/lib/buildings/access";
import { HttpError, jsonError, jsonOk, readJson, requirePathId } from "@/lib/http";

type Ctx = { params: Promise<{ buildingId: string; apartmentId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { buildingId, apartmentId } = await params;
    requirePathId(buildingId, "Building");
    requirePathId(apartmentId, "Apartment");
    const user = await requireApiUser();
    return jsonOk(await getApartment(user.id, buildingId, apartmentId));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { buildingId, apartmentId } = await params;
    requirePathId(buildingId, "Building");
    requirePathId(apartmentId, "Apartment");
    const user = await requireApiUser();
    const parsed = validateApartment(await readJson(request), true);
    if (!parsed.ok) throw new HttpError(422, "Please fix the highlighted fields.", "VALIDATION_ERROR", undefined, parsed.errors);
    return jsonOk(await updateApartment(user.id, buildingId, apartmentId, parsed.value), 200, "Apartment updated.");
  } catch (error) {
    return jsonError(error);
  }
}
