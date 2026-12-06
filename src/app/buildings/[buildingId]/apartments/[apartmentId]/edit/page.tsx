// /buildings/:buildingId/apartments/:apartmentId/edit — edit an apartment (building admins)
import EditApartment from "@/components/apartments/EditApartment";
import { AccessNotice } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function EditApartmentPage({ params }: { params: Promise<{ buildingId: string; apartmentId: string }> }) {
  const { buildingId, apartmentId } = await params;
  const { context } = await loadBuildingPage(buildingId);
  if (!context) return null;

  if (context.role !== "BUILDING_ADMIN") {
    return (
      <AccessNotice
      title="Only building administrators can edit apartments"
      message="You do not have permission to edit this apartment."
      backHref="/dashboard/buildings"
      backLabel="Back to my buildings"
      />
    );
  }

  return <EditApartment buildingId={buildingId} buildingName={context.building.name} apartmentId={apartmentId} />;
}
