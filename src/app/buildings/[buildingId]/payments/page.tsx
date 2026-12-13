// /buildings/:buildingId/payments — building payments (Sprint 4, BIN-18 Payment Management)
import PaymentsWorkspace from "@/components/payments/PaymentsWorkspace";
import { AccessNotice } from "@/components/ui/states";
import { loadPaymentPage } from "./access";

export default async function PaymentsPage({ params }: { params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const page = await loadPaymentPage(buildingId);
  if (!page) return null; // the layout already shows "Building not available"

  if (!page.permissions.canView) {
    return (
      <AccessNotice
        title="Payments not available"
        message="Only building administrators and treasurers can view building payments. Residents see confirmed payments in their apartment statement."
        backHref="/dashboard/buildings"
        backLabel="Back to my buildings"
      />
    );
  }

  return <PaymentsWorkspace buildingId={buildingId} buildingName={page.context.building.name} />;
}
