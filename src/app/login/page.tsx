// app/login/page.tsx
"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AuthLayout,
  GoogleButton,
  Field,
  FormError,
  SubmitButton,
  validateEmail,
  validatePassword,
} from "../components/AuthLayout";

// Fake login for now (no backend yet). Demo: demo@test.com / password123
async function login(email: string, password: string) {
  await new Promise((r) => setTimeout(r, 1000));
  if (email === "demo@test.com" && password === "password123") {
    return { ok: true as const };
  }
  return { ok: false as const, error: "Invalid email or password." };
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");

    const newErrors = { email: validateEmail(email), password: validatePassword(password) };
    setErrors(newErrors);
    if (newErrors.email || newErrors.password) return;

    setLoading(true);
    const result = await login(email, password);
    setLoading(false);

    if (result.ok) router.push("/dashboard");
    else setFormError(result.error);
  }

  return (
    <AuthLayout title="Welcome back." subtitle="A clear picture of your shared finances awaits.">
      <GoogleButton disabled={loading} onClick={() => setFormError("Google sign-in isn't available yet.")} />

      <form onSubmit={handleSubmit} noValidate>
        <FormError message={formError} />
        <div className="space-y-8">
          <Field
            id="email"
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            error={errors.email}
          />
          <Field
            id="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            error={errors.password}
          />
        </div>
        <SubmitButton loading={loading} label="Sign in" loadingLabel="Signing in..." />
      </form>

      <p className="mt-10 text-center text-sm text-[#6B7F73]">
        New to Binaye?{" "}
        <Link href="/signup" className="font-semibold text-[#1A6B57] hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
