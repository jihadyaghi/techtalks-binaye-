import ExpenseAccessNotice from "@/app/components/expenses/ExpenseAccessNotice";
import ExpenseDetails from "@/app/components/expenses/ExpenseDetails";
import { PageHeader } from "@/components/ui/states";
import { getExpensePageContext } from "@/lib/expenses/page-context";

export default async function ExpenseDetailsPage({ params }: { params: Promise<{ buildingId: string; expenseId: string }> }) {
  const { buildingId, expenseId } = await params;
  const context = await getExpensePageContext(buildingId);
  if (!context) return <ExpenseAccessNotice />;
  return (
    <div>
      <PageHeader
        crumbs={[{ label: "My Buildings", href: "/dashboard/buildings" }, { label: context.buildingName }, { label: "Expenses", href: `/buildings/${buildingId}/expenses` }, { label: `#${expenseId}` }]}
        title="Expense details"
        description="Review expense information and its approval history."
      />
      <ExpenseDetails key={expenseId} buildingId={buildingId} expenseId={expenseId} currencyCode={context.currencyCode} permissions={context.permissions} />
    </div>
  );
}
