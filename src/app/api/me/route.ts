import { getCurrentUser } from "@/lib/dal";

/**
 * GET /api/me — the signed-in user, or 401.
 * Also a template for protecting any API route: check the user first.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  return Response.json({ user });
}
