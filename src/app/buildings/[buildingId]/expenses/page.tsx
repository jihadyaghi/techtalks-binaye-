import ExpensesWorkspace from "@/app/components/expenses/ExpensesWorkspace";
import ExpenseAccessNotice from "@/app/components/expenses/ExpenseAccessNotice";
import { getExpensePageContext } from "@/lib/expenses/page-context";

export default async function ExpensesPage({ params }: { params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const context = await getExpensePageContext(buildingId);
  if (!context) return <ExpenseAccessNotice />;
  return <ExpensesWorkspace {...context} />;
}
