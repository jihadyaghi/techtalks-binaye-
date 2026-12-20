import ExpenseAccessNotice from "@/app/components/expenses/ExpenseAccessNotice";
import ExpenseForm from "@/app/components/expenses/ExpenseForm";
import { AccessNotice, PageHeader } from "@/components/ui/states";
import { getExpensePageContext } from "@/lib/expenses/page-context";

export default async function NewExpensePage({ params }: { params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const context = await getExpensePageContext(buildingId);
  if (!context) return <ExpenseAccessNotice />;
  const listHref = `/buildings/${buildingId}/expenses`;
  if (!context.permissions.canRecord) {
    return (
      <AccessNotice
        title="Adding expenses not available"
        message="Only treasurers can record expenses. A building administrator also needs the treasurer role to record them."
        backHref={listHref}
        backLabel="Back to expenses"
      />
    );
  }
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        crumbs={[{ label: "My Buildings", href: "/dashboard/buildings" }, { label: context.buildingName }, { label: "Expenses", href: listHref }, { label: "Add expense" }]}
        title="Add an expense"
        description="Record a shared building cost. It is billed only after a building administrator approves it."
      />
      <ExpenseForm buildingId={buildingId} currencyCode={context.currencyCode} />
    </div>
  );
}
