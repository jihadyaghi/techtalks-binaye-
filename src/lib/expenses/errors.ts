export class ExpenseError extends Error {
  constructor(public readonly status: number, message: string, public readonly code: string) {
    super(message);
    this.name = "ExpenseError";
  }
}

export function expenseErrorResponse(error: unknown): Response {
  if (error instanceof ExpenseError) return Response.json({ success: false, error: { code: error.code, message: error.message } }, { status: error.status });
  if ((error as { code?: string } | null)?.code === "ER_DUP_ENTRY") return Response.json({ success: false, error: { code: "CONFLICT", message: "A category with that name already exists." } }, { status: 409 });
  console.error("Expense request failed", error);
  return Response.json({ success: false, error: { code: "INTERNAL_ERROR", message: "The request could not be completed." } }, { status: 500 });
}

export async function readExpenseJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await request.json();
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {}
  throw new ExpenseError(400, "Request body must be a JSON object.", "INVALID_JSON");
}
