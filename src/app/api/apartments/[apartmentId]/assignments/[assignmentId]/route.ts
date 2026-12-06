// PATCH /api/apartments/:apartmentId/assignments/:assignmentId  { endDate }  -> end an owner/tenant assignment
// (There is intentionally no DELETE: ending keeps the history.)
import { getApartmentAccess, getCurrentUser, requireManage } from "@/lib/assignments/access";
import { ApiError, toErrorResponse } from "@/lib/assignments/errors";
import { endAssignment } from "@/lib/assignments/service";
import { isPositiveId, validateEndAssignment } from "@/lib/assignments/validation";

type Ctx = { params: Promise<{ apartmentId: string; assignmentId: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { apartmentId, assignmentId } = await params;
    if (!isPositiveId(apartmentId) || !isPositiveId(assignmentId)) throw new ApiError(404, "Assignment not found.");

    const user = await getCurrentUser();
    const access = await getApartmentAccess(user, apartmentId);
    requireManage(access);

    const body = await request.json().catch(() => null);
    const parsed = validateEndAssignment(body);
    if (!parsed.ok) throw new ApiError(422, "Please fix the highlighted fields.", parsed.errors);

    const assignment = await endAssignment(apartmentId, assignmentId, parsed.value.endDate, user.id);
    return Response.json({ assignment });
  } catch (err) {
    return toErrorResponse(err);
  }
}
