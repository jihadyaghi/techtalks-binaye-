import { redirect } from "next/navigation";
import { AccessNotice } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function BuildingHome({ params }: { params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const { context } = await loadBuildingPage(buildingId);
  if (context && context.role !== "RESIDENT") redirect(`/buildings/${buildingId}/apartments`);
  return (
    <AccessNotice
      title="Resident view is coming soon"
      message="Residents will see their own apartment here once apartment-level access is released. Building apartment lists are only shown to administrators and treasurers."
      backHref="/dashboard"
      backLabel="Back to dashboard"
    />
  );
}
