// /buildings/:buildingId/payments/:paymentId/reverse — request a linked full reversal (treasurers)
import PaymentReversalForm from "@/components/payments/PaymentReversalForm";
import { AccessNotice } from "@/components/ui/states";
import { loadPaymentPage } from "../../access";

export default async function ReversePaymentPage({ params }: { params: Promise<{ buildingId: string; paymentId: string }> }) {
  const { buildingId, paymentId } = await params;
  const page = await loadPaymentPage(buildingId);
  if (!page) return null;

  if (!page.permissions.canRequestReversal) {
    return (
      <AccessNotice
        title="Reversals not available"
        message="Only treasurers can request payment reversals."
        backHref={`/buildings/${buildingId}/payments/${paymentId}`}
        backLabel="Back to payment"
      />
    );
  }

  return <PaymentReversalForm buildingId={buildingId} buildingName={page.context.building.name} paymentId={paymentId} />;
}
