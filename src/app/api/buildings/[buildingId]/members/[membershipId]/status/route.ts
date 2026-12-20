import {
  jsonOk,
  jsonError,
  readJson,
  requirePathId,
} from "@/lib/http";

import { requireApiUser } from "@/lib/buildings/access";

import {
  changeMemberStatus,
} from "@/lib/memberships/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    buildingId: string;
    membershipId: string;
  }>;
};

export async function PATCH(
  request: Request,
  context: RouteContext
): Promise<Response> {
  try {
    const user = await requireApiUser();
    const params = await context.params;

    const buildingId = requirePathId(
      params.buildingId,
      "Building"
    );

    const membershipId = requirePathId(
      params.membershipId,
      "Member"
    );

    const body = await readJson(request);

    const result = await changeMemberStatus(
      buildingId,
      membershipId,
      user.id,
      body
    );

    return jsonOk(
      result,
      200,
      "Membership status updated successfully."
    );
  } catch (error) {
    return jsonError(error);
  }
}