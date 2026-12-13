import { ExpenseError, expenseErrorResponse, readExpenseJson } from "@/lib/expenses/errors";
import { requireExpenseUserId } from "@/lib/expenses/current-user";
import { rejectExpense } from "@/lib/expenses/service";
export const runtime = "nodejs";
type Context = { params: Promise<{ buildingId: string; expenseId: string }> };
export async function POST(request: Request, context: Context) {
  try {
    const { buildingId, expenseId } = await context.params;
    const body = await readExpenseJson(request);
    if (typeof body.reason !== "string") throw new ExpenseError(400, "A rejection reason is required.", "REJECTION_REASON_REQUIRED");
    return Response.json({ success: true, data: await rejectExpense(buildingId, expenseId, await requireExpenseUserId(), body.reason) });
  } catch (error) { return expenseErrorResponse(error); }
}
