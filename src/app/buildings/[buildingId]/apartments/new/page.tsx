// /buildings/:buildingId/apartments/new — add an apartment (building admins)
import ApartmentForm from "@/components/apartments/ApartmentForm";
import { AccessNotice, PageHeader } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function NewApartmentPage({ params }: { params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const { context } = await loadBuildingPage(buildingId);
  if (!context) return null;
  const listHref = `/buildings/${buildingId}/apartments`;

  if (context.role !== "BUILDING_ADMIN") {
    return (
      <AccessNotice
        title="Only building administrators can add apartments"
        message="Ask a building administrator if an apartment is missing."
        backHref={context.role === "TREASURER" ? listHref : "/dashboard"}
        backLabel={context.role === "TREASURER" ? "Back to apartments" : "Back to dashboard"}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[{ label: "Workspace", href: "/dashboard" }, { label: context.building.name }, { label: "Apartments", href: listHref }, { label: "Add apartment" }]}
        title="Add apartment"
        description={`Register a new apartment in ${context.building.name}.`}
      />
      <ApartmentForm buildingId={buildingId} cancelHref={listHref} />
    </div>
  );
}
