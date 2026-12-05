// GET /api/apartments/:apartmentId/assignable-users -> active members of the building (for the "Add" form)
import { getApartmentAccess, getCurrentUser, requireManage } from "@/lib/assignments/access";
import { ApiError, toErrorResponse } from "@/lib/assignments/errors";
import { listAssignableUsers } from "@/lib/assignments/service";
import { isPositiveId } from "@/lib/assignments/validation";

type Ctx = { params: Promise<{ apartmentId: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { apartmentId } = await params;
    if (!isPositiveId(apartmentId)) throw new ApiError(404, "Apartment not found.");

    const user = await getCurrentUser();
    const access = await getApartmentAccess(user, apartmentId);
    requireManage(access);

    return Response.json({ users: await listAssignableUsers(access.buildingId) });
  } catch (err) {
    return toErrorResponse(err);
  }
}
