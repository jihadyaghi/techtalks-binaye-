import { expenseErrorResponse, readExpenseJson } from "@/lib/expenses/errors";
import { requireExpenseUserId } from "@/lib/expenses/current-user";
import { createExpense, listExpenses } from "@/lib/expenses/service";

export const runtime = "nodejs";
type Context = { params: Promise<{ buildingId: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const { buildingId } = await context.params;
    const userId = await requireExpenseUserId();
    const search = new URL(request.url).searchParams;
    const data = await listExpenses(buildingId, userId, { month: search.get("month"), categoryId: search.get("categoryId"), status: search.get("status"), search: search.get("search"), page: search.get("page") });
    return Response.json({ success: true, data });
  } catch (error) { return expenseErrorResponse(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    const { buildingId } = await context.params;
    const data = await createExpense(buildingId, await requireExpenseUserId(), await readExpenseJson(request));
    return Response.json({ success: true, data }, { status: 201 });
  } catch (error) { return expenseErrorResponse(error); }
}
