// Loading, error, empty and access states shared by the building pages (Binaye dashboard style).
import Link from "next/link";
import type { ReactNode } from "react";

export function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-xl border border-[#e4e9e6] bg-white p-6 text-sm text-[#7c8981]">
      <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-[#cfe0d6] border-t-[#1c765a]" />
      {label}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", message, onRetry }: { title?: string; message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-[#edd7d5] bg-[#fff8f7] p-5">
      <p className="text-sm font-semibold text-[#8f3b32]">{title}</p>
      <p className="mt-1 text-sm text-[#a2463c]">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-4 rounded-lg border border-[#e6cfcb] bg-white px-4 py-2 text-xs font-semibold text-[#8f3b32] hover:bg-[#fdf1ef]">
          Try again
        </button>
      )}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="rounded-lg border border-[#d5e8dc] bg-[#f3faf5] px-4 py-3 text-sm text-[#2f6b47]">
      {children}
    </div>
  );
}

/** Shown when the user's role doesn't allow a page (the API enforces this too). */
export function AccessNotice({ title, message, backHref, backLabel }: { title: string; message: string; backHref: string; backLabel: string }) {
  return (
    <div className="rounded-xl border border-[#e4e9e6] bg-[#fbfcfb] p-8 text-center">
      <p className="text-base font-semibold text-[#2b4339]">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#7c8981]">{message}</p>
      <Link href={backHref} className="mt-5 inline-block rounded-lg border border-[#dce6df] bg-white px-4 py-2.5 text-xs font-semibold text-[#456952] hover:bg-[#f7faf7]">
        {backLabel}
      </Link>
    </div>
  );
}

export function PageHeader({ crumbs, title, description, action }: { crumbs: { label: string; href?: string }[]; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#87938d]">
          {crumbs.map((crumb, index) => (
            <span key={`${crumb.label}-${index}`} className="flex items-center gap-2">
              {index > 0 && <span aria-hidden="true">›</span>}
              {crumb.href ? <Link href={crumb.href} className="hover:text-[#1c765a] hover:underline">{crumb.label}</Link> : <span aria-current="page">{crumb.label}</span>}
            </span>
          ))}
        </nav>
        <h1 className="mt-3 break-words text-2xl font-semibold tracking-tight text-[#173b34] sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-xl text-sm leading-6 text-[#77857d]">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-[#1c765a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17684f] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1c765a] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#dce6df] bg-white px-4 py-2.5 text-sm font-semibold text-[#456952] hover:bg-[#f7faf7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1c765a] focus-visible:ring-offset-2 disabled:opacity-50";
