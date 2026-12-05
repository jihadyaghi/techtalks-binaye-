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
        message="You can still view the apartment's details."
        backHref={context.role === "TREASURER" ? `/buildings/${buildingId}/apartments/${apartmentId}` : "/dashboard"}
        backLabel={context.role === "TREASURER" ? "Back to apartment" : "Back to dashboard"}
      />
    );
  }

  return <EditApartment buildingId={buildingId} buildingName={context.building.name} apartmentId={apartmentId} />;
}
