import {
  jsonOk,
  jsonError,
  requirePathId,
} from "@/lib/http";

import { requireApiUser } from "@/lib/buildings/access";

import {
  getMemberDetails,
} from "@/lib/memberships/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    buildingId: string;
    membershipId: string;
  }>;
};

export async function GET(
  _request: Request,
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

    const result = await getMemberDetails(
      buildingId,
      membershipId,
      user.id
    );

    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}