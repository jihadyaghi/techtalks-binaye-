import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

/**
 * Optimistic route protection (Next.js 16 "proxy", formerly middleware).
 * Rules live in `authConfig.callbacks.authorized`.
 *
 * This is only the first line of defence. Server code must still call
 * `requireUser()` from `@/lib/dal` before reading private data.
 */
const { auth } = NextAuth(authConfig);

export default auth;

export const config = {
  // Run on everything except static files and images.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
