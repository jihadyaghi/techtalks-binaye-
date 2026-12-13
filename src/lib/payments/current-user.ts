// The signed-in user for payment API routes (Sprint 1 Auth.js session, verified against MySQL).
import "server-only";
import { getCurrentUser } from "@/lib/dal";
import { PaymentError } from "./errors";

export async function requirePaymentUserId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user?.id) throw new PaymentError(401, "Your session has ended. Please sign in again.", "UNAUTHENTICATED");
  return String(user.id);
}
