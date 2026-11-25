// app/components/AuthLayout.tsx
// Shared layout + pieces for the Login and Sign up pages (Binaye design).
import { Inter } from "next/font/google";
import type { ReactNode, InputHTMLAttributes } from "react";

const inter = Inter({ subsets: ["latin"] });

/* ---------- Logo ---------- */
function Logo() {
  return (
    <div className="flex items-center gap-3">
      <svg width="36" height="40" viewBox="0 0 36 40" aria-hidden="true">
        <rect x="0" y="14" width="9" height="26" rx="3" fill="#2D6A4F" />
        <rect x="13" y="4" width="9" height="36" rx="3" fill="#1F5A43" />
        <rect x="26" y="10" width="9" height="30" rx="3" fill="#74A98A" />
      </svg>
      <span className="text-[40px] font-bold leading-none tracking-tight text-[#1F3D2E]">
        binaye<span className="text-[#2D8A63]">.</span>
      </span>
    </div>
  );
}

/* ---------- Building illustration ---------- */
function Building() {
  return (
    <div className="relative ml-[175px] mt-16 w-fit">
      <svg width="124" height="156" viewBox="0 0 124 156" aria-hidden="true">
        <rect x="6" y="6" width="112" height="144" rx="18" fill="none" stroke="#6E9677" strokeWidth="10" />
        {[34, 66, 98].map((y) => (
          <g key={y}>
            <rect x="30" y={y} width="22" height="13" rx="6.5" fill="#6E9677" />
            <rect x="72" y={y} width="22" height="13" rx="6.5" fill="#6E9677" />
          </g>
        ))}
        <path d="M46 150 V128 a6 6 0 0 1 6 -6 h20 a6 6 0 0 1 6 6 V150" fill="none" stroke="#6E9677" strokeWidth="10" />
      </svg>
      <div className="absolute left-[130px] top-20 whitespace-nowrap flex items-center gap-3 rounded-lg bg-white px-5 py-5 text-sm text-[#5C7F68] shadow-[0_8px_24px_rgba(31,61,46,0.08)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5C8A6A" strokeWidth="2.5" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        All settled up.
      </div>
    </div>
  );
}

/* ---------- Page layout ---------- */
export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className={`${inter.className} flex min-h-screen bg-[#F5F7F6]`}>
      {/* Left panel (hidden on small screens) */}
      <aside className="hidden w-1/2 flex-col justify-between bg-[#E9EFE6] px-16 py-12 lg:flex">
        <Logo />
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6E9677]">
            Good neighbors. Clear numbers.
          </p>
          <h2 className="mt-8 text-[56px] font-medium leading-[1.2] tracking-[-0.03em] text-[#2F5A40]">
            A little less admin.
            <br />A lot more harmony.
          </h2>
          <p className="mt-8 text-lg text-[#6E9677]">Your building&rsquo;s finances, finally under one roof.</p>
          <Building />
        </div>
        <p className="text-xs text-[#7D9A86]">Thoughtfully built for the place you call home.</p>
      </aside>

      {/* Right panel */}
      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-[425px]">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5C8A6A]">Welcome to Binaye</p>
          <h1 className="mt-6 text-[38px] font-medium tracking-[-0.02em] text-[#1F3D2E]">{title}</h1>
          <p className="mt-5 text-[15px] text-[#6B7F73]">{subtitle}</p>
          {children}
          <p className="mt-10 text-center text-xs text-[#7D8F84]">
            Demo only. Don&rsquo;t use a real password. Data resets on refresh.
          </p>
        </div>
      </main>
    </div>
  );
}

/* ---------- Google button + divider ---------- */
export function GoogleButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="mt-10 flex w-full items-center justify-center gap-4 rounded-md border border-[#E2E8E4] bg-white py-[18px] text-sm font-medium text-[#1F3D2E] transition hover:bg-[#FAFBFA] disabled:opacity-60"
      >
        <span className="text-lg font-bold text-[#4F8A63]">G</span>
        Continue with Google
      </button>
      <div className="my-8 flex items-center gap-4">
        <span className="h-px flex-1 bg-[#E2E8E4]" />
        <span className="text-xs text-[#7D8F84]">or continue with email</span>
        <span className="h-px flex-1 bg-[#E2E8E4]" />
      </div>
    </>
  );
}

/* ---------- Input field ---------- */
export function Field({
  label,
  error,
  id,
  ...props
}: { label: string; error?: string; id: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-3 block text-[13px] font-medium text-[#1F3D2E]">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={!!error}
        className={`w-full rounded-md border bg-[#F7F9F8] px-4 py-[15px] text-[15px] text-[#1F3D2E] outline-none transition placeholder:text-[#9AA8A0] focus:bg-white focus:ring-2 disabled:opacity-60 ${
          error
            ? "border-red-400 focus:border-red-400 focus:ring-red-100"
            : "border-[#E2E8E4] focus:border-[#1A6B57] focus:ring-[#1A6B57]/15"
        }`}
        {...props}
      />
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
    </div>
  );
}

/* ---------- Error box ---------- */
export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}

/* ---------- Green submit button ---------- */
export function SubmitButton({ loading, label, loadingLabel }: { loading: boolean; label: string; loadingLabel: string }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="mt-8 flex w-full items-center justify-center gap-3 rounded-md bg-[#1A6B57] py-[17px] text-[15px] font-semibold text-white shadow-sm transition hover:bg-[#155947] disabled:cursor-not-allowed disabled:opacity-75"
    >
      {loading ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          {loadingLabel}
        </>
      ) : (
        <>
          {label}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </>
      )}
    </button>
  );
}

/* ---------- Validation helpers ---------- */
export function validateEmail(email: string) {
  if (!email.trim()) return "Email is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email.";
}

export function validatePassword(password: string) {
  if (!password) return "Password is required.";
  if (password.length < 8) return "Password must be at least 8 characters.";
}