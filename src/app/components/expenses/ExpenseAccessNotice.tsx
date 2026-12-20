import { AccessNotice } from "@/components/ui/states";

/** Shown to members who hold neither management role. The API refuses them as well. */
export default function ExpenseAccessNotice() {
  return (
    <AccessNotice
      title="Expenses not available"
      message="Only building administrators and treasurers can view shared expenses. Residents see their own dues in their apartment statement."
      backHref="/dashboard/buildings"
      backLabel="Back to my buildings"
    />
  );
}
