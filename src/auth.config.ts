import type { NextAuthConfig } from "next-auth";

/**
 * Auth.js settings shared by `src/auth.ts` and `src/proxy.ts`.
 *
 * This file must NOT import the database or bcrypt: the proxy runs on every
 * request, so it only does a fast, cookie-based (optimistic) check. The real,
 * database-backed check happens in `src/auth.ts` and `src/lib/dal.ts`.
 */

/**
 * Pages anyone can open without being signed in. Everything else is private.
 * Signed-in users are sent from /login and /signup to the dashboard by those
 * pages' layout.tsx, which checks the session in MySQL. Doing it here would
 * loop on a revoked session, because the cookie alone still looks valid.
 */
const PUBLIC_PAGES = ["/", "/login", "/signup"];

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    // Credentials sign-in requires the JWT strategy in Auth.js. The JWT only
    // carries an opaque session token; the session itself lives in MySQL
    // (`auth_sessions`), so it can be revoked on logout.
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  providers: [], // added in src/auth.ts (needs the database)
  callbacks: {
    /** Runs in the proxy for every matched request. */
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isLoggedIn = Boolean(auth?.user);

      // Auth.js's own endpoints (sign-in, sign-out, CSRF, session).
      if (pathname.startsWith("/api/auth")) return true;

      if (PUBLIC_PAGES.includes(pathname)) return true;

      // Everything else is private (deny by default).
      if (isLoggedIn) return true;

      if (pathname.startsWith("/api/")) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      return false; // redirect to /login?callbackUrl=...
    },
  },
} satisfies NextAuthConfig;
