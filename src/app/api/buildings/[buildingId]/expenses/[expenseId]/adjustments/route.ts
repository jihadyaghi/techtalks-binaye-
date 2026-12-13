import { expenseErrorResponse, readExpenseJson } from "@/lib/expenses/errors";
import { requireExpenseUserId } from "@/lib/expenses/current-user";
import { createAdjustment } from "@/lib/expenses/service";
export const runtime = "nodejs";
type Context = { params: Promise<{ buildingId: string; expenseId: string }> };
export async function POST(request: Request, context: Context) {
  try { const { buildingId, expenseId } = await context.params; return Response.json({ success: true, data: await createAdjustment(buildingId, expenseId, await requireExpenseUserId(), await readExpenseJson(request)) }, { status: 201 }); }
  catch (error) { return expenseErrorResponse(error); }
}
