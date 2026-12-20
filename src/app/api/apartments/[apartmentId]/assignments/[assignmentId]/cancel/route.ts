import {
  getApartmentAccess,
  getCurrentUser,
  requireManage,
} from "@/lib/assignments/access";

import {
  ApiError,
  toErrorResponse,
} from "@/lib/assignments/errors";

import {
  cancelAssignment,
} from "@/lib/assignments/service";

import {
  isPositiveId,
  validateCancelAssignment,
} from "@/lib/assignments/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = {
  params: Promise<{
    apartmentId: string;
    assignmentId: string;
  }>;
};

export async function POST(
  request: Request,
  { params }: Ctx
) {
  try {
    const {
      apartmentId,
      assignmentId,
    } = await params;

    if (
      !isPositiveId(apartmentId) ||
      !isPositiveId(assignmentId)
    ) {
      throw new ApiError(
        404,
        "Assignment not found."
      );
    }

    const user = await getCurrentUser();

    const access = await getApartmentAccess(
      user,
      apartmentId
    );

    requireManage(access);

    const body = await request
      .json()
      .catch(() => null);

    const parsed = validateCancelAssignment(body);

    if (!parsed.ok) {
      throw new ApiError(
        422,
        "Please fix the highlighted fields.",
        parsed.errors
      );
    }

    const assignment = await cancelAssignment(
      apartmentId,
      assignmentId,
      parsed.value.reason,
      user.id
    );

    return Response.json(
      { assignment },
      { status: 200 }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}