import { getExpensePageContext } from "@/lib/expenses/page-context";
import ExpenseDetails from "@/app/components/expenses/ExpenseDetails";

export default async function ExpenseDetailsPage({ params }: { params: Promise<{ buildingId: string; expenseId: string }> }) {
  const { buildingId, expenseId } = await params;
  const context = await getExpensePageContext(buildingId);
  return <section className="mx-auto max-w-5xl px-5 py-10 sm:px-8"><p className="text-xs font-medium uppercase tracking-[.16em] text-[#72907f]">{context.buildingName}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Expense details</h1><p className="mt-2 text-sm text-[#7b8981]">Review expense information and its approval history.</p><ExpenseDetails buildingId={buildingId} expenseId={expenseId} currencyCode={context.currencyCode} role={context.role}/></section>;
}
