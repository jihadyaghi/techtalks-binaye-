"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { hashPassword } from "@/lib/auth/password";
import { setupProblemMessage } from "@/lib/auth/setup-errors";
import { createUser, EmailTakenError } from "@/lib/auth/users";
import { signupSchema } from "@/lib/auth/validation";

export type AuthResult = { ok: true } | { ok: false; error: string };

const GENERIC_LOGIN_ERROR = "Invalid email or password.";

async function signInWithCredentials(email: string, password: string): Promise<AuthResult> {
  try {
    await signIn("credentials", { email, password, redirect: false });
    return { ok: true };
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin" && "code" in error && error.code === "too_many_attempts") {
        return { ok: false, error: "Too many failed attempts. Try again in 15 minutes." };
      }
      if (error.type === "CredentialsSignin") return { ok: false, error: GENERIC_LOGIN_ERROR };
      console.error("[auth] sign-in failed", error);
      return { ok: false, error: setupProblemMessage(error) ?? "Something went wrong. Please try again." };
    }
    const problem = setupProblemMessage(error);
    if (problem) {
      console.error("[auth] sign-in failed", error);
      return { ok: false, error: problem };
    }
    throw error;
  }
}

/** Checks the email and password and starts a session. */
export async function login(email: string, password: string): Promise<AuthResult> {
  return signInWithCredentials(email, password);
}

/** Creates an account and signs the new user in. */
export async function signup(name: string, email: string, password: string): Promise<AuthResult> {
  const parsed = signupSchema.safeParse({ name, email, password });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid details." };
  }

  try {
    await createUser({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
    });
  } catch (error) {
    if (error instanceof EmailTakenError) return { ok: false, error: error.message };
    const problem = setupProblemMessage(error);
    if (problem) {
      console.error("[auth] sign-up failed", error);
      return { ok: false, error: problem };
    }
    throw error;
  }

  return signInWithCredentials(parsed.data.email, parsed.data.password);
}

/** Ends the session (deletes it from MySQL and clears the cookie). */
export async function logout() {
  await signOut({ redirectTo: "/login" });
}
