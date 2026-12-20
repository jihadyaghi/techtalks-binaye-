import { expenseErrorResponse } from "@/lib/expenses/errors";
import { requireExpenseUserId } from "@/lib/expenses/current-user";
import { getExpenseDashboardData } from "@/lib/expenses/service";
export const runtime = "nodejs";
type Context = { params: Promise<{ buildingId: string }> };
export async function GET(request: Request, context: Context) {
  try {
    const { buildingId } = await context.params;
    const month = new URL(request.url).searchParams.get("month") ?? "";
    return Response.json({ success: true, data: await getExpenseDashboardData(buildingId, month, await requireExpenseUserId()) });
  } catch (error) { return expenseErrorResponse(error); }
}
