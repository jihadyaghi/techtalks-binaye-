import ExpensesWorkspace from "@/app/components/expenses/ExpensesWorkspace";
import { getExpensePageContext } from "@/lib/expenses/page-context";

export default async function ExpensesPage({ params }: { params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const context = await getExpensePageContext(buildingId);
  return <ExpensesWorkspace {...context} />;
}
