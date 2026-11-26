import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

/**
 * Data Access Layer: the authoritative auth check.
 *
 * Call one of these at the top of every Server Component, Server Action and
 * Route Handler that touches private data. The proxy (src/proxy.ts) only does
 * a quick cookie check; these verify the session against MySQL.
 */

/** The signed-in user, or null. Cached for the duration of one request. */
export const getCurrentUser = cache(async () => {
  const session = await auth();
  return session?.user?.id ? session.user : null;
});

/** For pages and Server Actions: redirects to /login when signed out. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
