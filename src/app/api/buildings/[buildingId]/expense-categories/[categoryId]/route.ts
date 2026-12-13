import { expenseErrorResponse, readExpenseJson } from "@/lib/expenses/errors";
import { requireExpenseUserId } from "@/lib/expenses/current-user";
import { updateCategory } from "@/lib/expenses/service";
export const runtime = "nodejs";
type Context = { params: Promise<{ buildingId: string; categoryId: string }> };
export async function PATCH(request: Request, context: Context) {
  try { const { buildingId, categoryId } = await context.params; return Response.json({ success: true, data: await updateCategory(buildingId, categoryId, await requireExpenseUserId(), await readExpenseJson(request)) }); }
  catch (error) { return expenseErrorResponse(error); }
}
