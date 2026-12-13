import "server-only";
import { getCurrentUser } from "@/lib/dal";
import { ExpenseError } from "./errors";

export async function requireExpenseUserId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user?.id) throw new ExpenseError(401, "Please sign in to continue.", "UNAUTHENTICATED");
  return String(user.id);
}
