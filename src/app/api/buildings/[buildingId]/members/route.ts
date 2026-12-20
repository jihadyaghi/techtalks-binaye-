import {
  jsonOk,
  jsonError,
  readJson,
  requirePathId,
} from "@/lib/http";

import { requireApiUser } from "@/lib/buildings/access";

import {
  getMembers,
  addMember,
} from "@/lib/memberships/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    buildingId: string;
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

    const result = await getMembers(
      buildingId,
      user.id
    );

    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(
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

    const body = await readJson(request);

    const result = await addMember(
      buildingId,
      user.id,
      body
    );

    return jsonOk(
      result,
      201,
      "Building member added successfully."
    );
  } catch (error) {
    return jsonError(error);
  }
}