// GET  /api/apartments/:apartmentId/assignments  -> current owners/tenant, upcoming and history
// POST /api/apartments/:apartmentId/assignments  -> assign an owner or tenant
import { getApartmentAccess, getCurrentUser, requireManage } from "@/lib/assignments/access";
import { ApiError, toErrorResponse } from "@/lib/assignments/errors";
import { createAssignment, listAssignments } from "@/lib/assignments/service";
import { isPositiveId, validateNewAssignment } from "@/lib/assignments/validation";

type Ctx = { params: Promise<{ apartmentId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { apartmentId } = await params;
    if (!isPositiveId(apartmentId)) throw new ApiError(404, "Apartment not found.");

    const user = await getCurrentUser();
    const access = await getApartmentAccess(user, apartmentId);
    const assignments = await listAssignments(apartmentId);

    return Response.json({
      apartment: { id: access.apartmentId, buildingId: access.buildingId, unitLabel: access.unitLabel },
      canManage: access.canManage,
      currentOwners: assignments.filter((a) => a.type === "OWNER" && a.status === "CURRENT"),
      currentTenant: assignments.find((a) => a.type === "TENANT" && a.status === "CURRENT") ?? null,
      upcoming: assignments.filter((a) => a.status === "UPCOMING"),
      history: assignments,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { apartmentId } = await params;
    if (!isPositiveId(apartmentId)) throw new ApiError(404, "Apartment not found.");

    const user = await getCurrentUser();
    const access = await getApartmentAccess(user, apartmentId);
    requireManage(access);

    const body = await request.json().catch(() => null);
    const parsed = validateNewAssignment(body);
    if (!parsed.ok) throw new ApiError(422, "Please fix the highlighted fields.", parsed.errors);

    const assignment = await createAssignment(apartmentId, access.buildingId, parsed.value, user.id);
    return Response.json({ assignment }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
