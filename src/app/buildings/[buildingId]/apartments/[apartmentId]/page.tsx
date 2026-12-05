// /buildings/:buildingId/apartments/:apartmentId — apartment details
import ApartmentDetails from "@/components/apartments/ApartmentDetails";
import { AccessNotice } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function ApartmentPage({ params, searchParams }: { params: Promise<{ buildingId: string; apartmentId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { buildingId, apartmentId } = await params;
  const { updated } = await searchParams;
  const { context } = await loadBuildingPage(buildingId);
  if (!context) return null;

  if (context.role === "RESIDENT") {
    return (
      <AccessNotice
        title="Apartment details not available"
        message="Residents will see their own apartment once apartment-level access is released."
        backHref="/dashboard"
        backLabel="Back to dashboard"
      />
    );
  }

  return (
    <ApartmentDetails
      buildingId={buildingId}
      buildingName={context.building.name}
      apartmentId={apartmentId}
      notice={updated ? "Your changes were saved." : undefined}
    />
  );
}
