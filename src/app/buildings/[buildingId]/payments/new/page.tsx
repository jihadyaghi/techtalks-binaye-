// /buildings/:buildingId/payments/new — record a cash payment (treasurers)
import PaymentForm from "@/components/payments/PaymentForm";
import { AccessNotice } from "@/components/ui/states";
import { listPaymentApartments } from "@/lib/payments/service";
import { loadPaymentPage } from "../access";

export default async function NewPaymentPage({ params, searchParams }: { params: Promise<{ buildingId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { buildingId } = await params;
  const { apartmentId } = await searchParams;
  const page = await loadPaymentPage(buildingId);
  if (!page) return null;

  if (!page.permissions.canRecord) {
    return (
      <AccessNotice
        title="Recording payments not available"
        message="Only treasurers can record cash payments. A building administrator also needs the treasurer role to record payments."
        backHref={`/buildings/${buildingId}/payments`}
        backLabel="Back to payments"
      />
    );
  }

  const { apartments, currencyCode } = await listPaymentApartments(buildingId, String(page.user.id));
  return (
    <PaymentForm
      buildingId={buildingId}
      buildingName={page.context.building.name}
      apartments={apartments}
      currencyCode={currencyCode}
      initialApartmentId={typeof apartmentId === "string" ? apartmentId : undefined}
    />
  );
}
