import { expenseErrorResponse, readExpenseJson } from "@/lib/expenses/errors";
import { requireExpenseUserId } from "@/lib/expenses/current-user";
import { approveExpense } from "@/lib/expenses/service";
export const runtime = "nodejs";
type Context = { params: Promise<{ buildingId: string; expenseId: string }> };
export async function POST(request: Request, context: Context) {
  try {
    const { buildingId, expenseId } = await context.params;
    const userId = await requireExpenseUserId();
    return Response.json({ success: true, data: await approveExpense(buildingId, expenseId, userId, await readExpenseJson(request)) });
  }
  catch (error) { return expenseErrorResponse(error); }
}
