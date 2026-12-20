import { expenseErrorResponse, readExpenseJson } from "@/lib/expenses/errors";
import { requireExpenseUserId } from "@/lib/expenses/current-user";
import { createCategory, listCategories } from "@/lib/expenses/service";
export const runtime = "nodejs";
type Context = { params: Promise<{ buildingId: string }> };
export async function GET(_request: Request, context: Context) {
  try { const { buildingId } = await context.params; return Response.json({ success: true, data: await listCategories(buildingId, await requireExpenseUserId()) }); }
  catch (error) { return expenseErrorResponse(error); }
}
export async function POST(request: Request, context: Context) {
  try { const { buildingId } = await context.params; const body = await readExpenseJson(request); return Response.json({ success: true, data: await createCategory(buildingId, await requireExpenseUserId(), body.name) }, { status: 201 }); }
  catch (error) { return expenseErrorResponse(error); }
}
