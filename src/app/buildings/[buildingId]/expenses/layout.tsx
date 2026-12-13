import Link from "next/link";
import { requireUser } from "@/lib/dal";

export default async function ExpenseLayout({ children, params }: { children: React.ReactNode; params: Promise<{ buildingId: string }> }) {
  await requireUser();
  const { buildingId } = await params;
  return <main className="min-h-screen bg-[#f6f8f6] text-[#19372f]">
    <header className="flex min-h-[68px] items-center justify-between border-b border-[#e2e9e4] bg-white px-5 sm:px-8">
      <Link href="/dashboard" className="text-xl font-bold tracking-tight">binaye<span className="text-[#328368]">.</span></Link>
      <nav aria-label="Expense navigation" className="flex items-center gap-5 text-sm text-[#718178]">
        <Link className="hover:text-[#1f735b]" href={`/buildings/${buildingId}/expenses`}>Expenses</Link>
        <Link className="hover:text-[#1f735b]" href="/dashboard">Dashboard</Link>
      </nav>
    </header>
    {children}
  </main>;
}
