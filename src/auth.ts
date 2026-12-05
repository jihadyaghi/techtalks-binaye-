import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig, SESSION_MAX_AGE_SECONDS } from "./auth.config";
import { verifyPassword } from "@/lib/auth/password";
import { clearFailedLogins, isLoginBlocked, recordFailedLogin } from "@/lib/auth/rate-limit";
import {
  createSession,
  deleteExpiredSessions,
  deleteSession,
  validateSession,
} from "@/lib/auth/sessions";
import { findUserForLogin } from "@/lib/auth/users";
import { loginSchema } from "@/lib/auth/validation";

export class TooManyAttemptsError extends CredentialsSignin {
  code = "too_many_attempts";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        if (isLoginBlocked(email)) throw new TooManyAttemptsError();

        const found = await findUserForLogin(email);
        // verifyPassword runs even when the user doesn't exist, so response
        // time doesn't reveal which emails are registered.
        const passwordOk = await verifyPassword(password, found?.passwordHash);

        if (!found || !passwordOk || !found.isActive) {
          recordFailedLogin(email);
          return null; // -> "Invalid email or password."
        }

        clearFailedLogins(email);
        return found.user;
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,

    /**
     * Runs on sign-in and whenever the session is read on the server.
     * Returning null deletes the session cookie (user is signed out).
     */
    async jwt({ token, user }) {
      if (user?.id) {
        // Just signed in: open a server-side session.
        token.sessionToken = await createSession(user.id, SESSION_MAX_AGE_SECONDS);
        token.sub = user.id;
        deleteExpiredSessions().catch(() => {});
        return token;
      }

      if (!token.sessionToken) return null;

      // Every request: the session must still exist in MySQL (not logged out,
      // not expired) and the user must still be active.
      const sessionUser = await validateSession(token.sessionToken);
      if (!sessionUser) return null;

      token.sub = sessionUser.id;
      token.name = sessionUser.name;
      token.email = sessionUser.email;
      token.isPlatformAdmin = sessionUser.isPlatformAdmin;
      return token;
    },

    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.user.isPlatformAdmin = Boolean(token.isPlatformAdmin);
      return session;
    },
  },
  events: {
    async signOut(message) {
      // Revoke the server-side session so the old cookie can't be reused.
      if ("token" in message && message.token?.sessionToken) {
        await deleteSession(message.token.sessionToken);
      }
    },
  },
});
