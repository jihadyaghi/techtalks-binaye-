import { expenseErrorResponse } from "@/lib/expenses/errors";
import { requireExpenseUserId } from "@/lib/expenses/current-user";
import { approveExpense } from "@/lib/expenses/service";
export const runtime = "nodejs";
type Context = { params: Promise<{ buildingId: string; expenseId: string }> };
export async function POST(_request: Request, context: Context) {
  try { const { buildingId, expenseId } = await context.params; return Response.json({ success: true, data: await approveExpense(buildingId, expenseId, await requireExpenseUserId()) }); }
  catch (error) { return expenseErrorResponse(error); }
}
