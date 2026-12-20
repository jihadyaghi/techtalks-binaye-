import Link from "next/link";
import LogoutButton from "@/app/components/LogoutButton";
import { requireUser } from "@/lib/dal";

// The dashboard (and every page under it) is private.
// requireUser() checks the session in MySQL and redirects to /login if it's invalid.
export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const user = await requireUser();
  const link = "text-sm font-medium text-[#68766e] hover:text-[#196e58]";
  return (
    <div className="min-h-screen bg-[#f8faf8] text-[#173b34]">
      <header className="border-b border-[#e8ece9] bg-white px-5 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
          <Link href="/onboarding" aria-label="Binaye workspace" className="text-[24px] font-bold tracking-[-1.4px] text-[#173c34]">
            binaye<span className="text-[#408970]">.</span>
          </Link>
          <nav aria-label="Workspace navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/dashboard/buildings" className={link}>My Buildings</Link>
            <Link href="/dashboard/building-requests" className={link}>My Requests</Link>
            {user.isPlatformAdmin && <Link href="/admin/building-requests" className={link}>Administration</Link>}
            <LogoutButton />
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
