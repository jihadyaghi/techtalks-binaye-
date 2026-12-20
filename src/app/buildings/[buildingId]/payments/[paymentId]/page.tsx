// /buildings/:buildingId/payments/:paymentId — payment details
import PaymentDetails from "@/components/payments/PaymentDetails";
import { AccessNotice } from "@/components/ui/states";
import { loadPaymentPage } from "../access";

export default async function PaymentDetailsPage({ params, searchParams }: { params: Promise<{ buildingId: string; paymentId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { buildingId, paymentId } = await params;
  const { recorded, requested } = await searchParams;
  const page = await loadPaymentPage(buildingId);
  if (!page) return null;

  if (!page.permissions.canView) {
    return <AccessNotice title="Payment not available" message="Only building administrators and treasurers can view payment records." backHref="/dashboard/buildings" backLabel="Back to my buildings" />;
  }

  const notice = recorded ? "Payment recorded. It is pending until a building administrator approves it." : requested ? "Reversal requested. It is pending until a building administrator approves it." : undefined;
  return <PaymentDetails key={paymentId} buildingId={buildingId} buildingName={page.context.building.name} paymentId={paymentId} notice={notice} />;
}
