// The signed-in user for share API routes, using the team's Auth.js login (Sprint 1).
import "server-only";
import { getCurrentUser } from "@/lib/dal";
import { ShareError } from "./errors";

/** The signed-in user's id. Throws 401 when nobody is signed in or the session ended. */
export async function requireUserId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user?.id) throw new ShareError(401, "Please sign in to continue.", "UNAUTHENTICATED");
  return String(user.id);
}
