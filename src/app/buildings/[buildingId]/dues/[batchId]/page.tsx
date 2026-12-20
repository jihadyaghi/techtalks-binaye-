// /buildings/:buildingId/dues/:batchId — one dues run: review, issue or reject (BIN-17)
import DuesBatchDetails from "@/components/dues/DuesBatchDetails";
import { AccessNotice } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function DuesBatchPage({ params }: { params: Promise<{ buildingId: string; batchId: string }> }) {
  const { buildingId, batchId } = await params;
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

  return <DuesBatchDetails key={batchId} buildingId={buildingId} buildingName={context.building.name} batchId={batchId} />;
}
