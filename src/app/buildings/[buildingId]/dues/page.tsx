// /buildings/:buildingId/dues — Monthly Dues Calculation & Issuance (Sprint 4, BIN-17)
// The role comes from the database on the server, never from the browser.
import DuesWorkspace from "@/components/dues/DuesWorkspace";
import { AccessNotice } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function DuesPage({ params }: { params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const { context } = await loadBuildingPage(buildingId);
  if (!context) return null;

  if (context.role !== "BUILDING_ADMIN" && context.role !== "TREASURER") {
    return (
      <AccessNotice
        title="Monthly dues not available"
        message="Only building administrators and treasurers can manage monthly dues."
        backHref="/dashboard"
        backLabel="Back to dashboard"
      />
    );
  }

  return <DuesWorkspace buildingId={buildingId} buildingName={context.building.name} />;
}
