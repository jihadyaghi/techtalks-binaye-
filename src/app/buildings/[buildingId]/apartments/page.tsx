// /buildings/:buildingId/apartments — apartment list (Sprint 2, Apartment Management Frontend)
import ApartmentList from "@/components/apartments/ApartmentList";
import { AccessNotice } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function ApartmentsPage({ params, searchParams }: { params: Promise<{ buildingId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { buildingId } = await params;
  const { created } = await searchParams;
  const { context } = await loadBuildingPage(buildingId);
  if (!context) return null; // the layout already shows "Building not available"

  if (context.role !== "BUILDING_ADMIN") {
  return (
    <AccessNotice
      title="Apartment list not available"
      message="Only building administrators can view the building's apartment list."
      backHref="/dashboard/buildings"
      backLabel="Back to my buildings"
    />
  );
}

  const createdNumber = typeof created === "string" ? created.slice(0, 50) : undefined;
  return (
    <ApartmentList
      buildingId={buildingId}
      buildingName={context.building.name}
      canManage={context.role === "BUILDING_ADMIN"}
      notice={createdNumber ? `Apartment ${createdNumber} was added.` : undefined}
    />
  );
}
