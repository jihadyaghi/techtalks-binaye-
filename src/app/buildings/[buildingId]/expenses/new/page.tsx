import { getExpensePageContext } from "@/lib/expenses/page-context";
import ExpenseForm from "@/app/components/expenses/ExpenseForm";

export default async function NewExpensePage({ params }: { params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const context = await getExpensePageContext(buildingId);
  if (context.role !== "TREASURER") return <section className="mx-auto max-w-3xl px-5 py-12"><h1 className="text-2xl font-semibold">Expense entry is restricted to Treasurers</h1><p className="mt-2 text-sm text-[#748179]">Ask a Treasurer to record this expense.</p></section>;
  return <section className="mx-auto max-w-3xl px-5 py-10 sm:px-8"><div className="mb-7"><p className="text-xs font-medium uppercase tracking-[.16em] text-[#72907f]">{context.buildingName}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Add an expense</h1><p className="mt-2 text-sm text-[#7b8981]">Record a shared building cost for review.</p></div><ExpenseForm buildingId={buildingId} currencyCode={context.currencyCode}/></section>;
}
