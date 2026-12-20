import { expenseErrorResponse, readExpenseJson } from "@/lib/expenses/errors";
import { requireExpenseUserId } from "@/lib/expenses/current-user";
import { getExpenseDetails, updatePendingExpense } from "@/lib/expenses/service";

export const runtime = "nodejs";
type Context = { params: Promise<{ buildingId: string; expenseId: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const { buildingId, expenseId } = await context.params;
    return Response.json({ success: true, data: await getExpenseDetails(buildingId, expenseId, await requireExpenseUserId()) });
  } catch (error) { return expenseErrorResponse(error); }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const { buildingId, expenseId } = await context.params;
    return Response.json({ success: true, data: await updatePendingExpense(buildingId, expenseId, await requireExpenseUserId(), await readExpenseJson(request)) });
  } catch (error) { return expenseErrorResponse(error); }
}
