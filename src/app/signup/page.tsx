// app/signup/page.tsx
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

// Fake sign up for now (no backend yet).
async function signup(name: string, email: string) {
  await new Promise((r) => setTimeout(r, 1000));
  if (email === "demo@test.com") {
    return { ok: false as const, error: "An account with this email already exists." };
  }
  return { ok: true as const, user: { name, email } };
}

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");

    const newErrors = {
      name: name.trim() ? undefined : "Full name is required.",
      email: validateEmail(email),
      password: validatePassword(password),
    };
    setErrors(newErrors);
    if (newErrors.name || newErrors.email || newErrors.password) return;

    setLoading(true);
    const result = await signup(name, email);
    setLoading(false);

    if (result.ok) router.push("/dashboard");
    else setFormError(result.error);
  }

  return (
    <AuthLayout title="Make yourself at home." subtitle="Create an account to join your building.">
      <GoogleButton disabled={loading} onClick={() => setFormError("Google sign-in isn't available yet.")} />

      <form onSubmit={handleSubmit} noValidate>
        <FormError message={formError} />
        <div className="space-y-8">
          <Field
            id="name"
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Alex Morgan"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={loading}
            error={errors.name}
          />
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
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            error={errors.password}
          />
        </div>
        <SubmitButton loading={loading} label="Create account" loadingLabel="Creating account..." />
      </form>

      <p className="mt-10 text-center text-sm text-[#6B7F73]">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-[#1A6B57] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
