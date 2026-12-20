// /buildings/:buildingId/apartments/:apartmentId/residents — owners and tenants of one apartment (BIN-12)
import ResidentsManager from "@/app/apartments/[apartmentId]/residents/ResidentsManager";
import { AccessNotice, PageHeader } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function ApartmentResidentsPage({ params }: { params: Promise<{ buildingId: string; apartmentId: string }> }) {
  const { buildingId, apartmentId } = await params;
  const { context } = await loadBuildingPage(buildingId);
  if (!context) return null; // the layout already shows "Building not available"

  if (!context.roles.includes("BUILDING_ADMIN")) {
    return (
      <AccessNotice
        title="Owners and tenants not available"
        message="Only building administrators can manage apartment owners and tenants."
        backHref="/dashboard/buildings"
        backLabel="Back to my buildings"
      />
    );
  }

  const listHref = `/buildings/${buildingId}/apartments`;
  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[
          { label: "My Buildings", href: "/dashboard/buildings" },
          { label: context.building.name },
          { label: "Apartments", href: listHref },
          { label: "Apartment details", href: `${listHref}/${apartmentId}` },
          { label: "Owners & tenants" },
        ]}
        title="Owners & tenants"
        description="Assign owners and tenants, end current assignments and cancel upcoming ones. The full history is kept."
      />
      <ResidentsManager key={apartmentId} apartmentId={apartmentId} />
    </div>
  );
}
