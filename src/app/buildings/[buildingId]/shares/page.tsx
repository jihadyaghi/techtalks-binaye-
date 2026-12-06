// /buildings/:buildingId/shares — apartment contribution shares (Sprint 2, Share Management)
// The role comes from the database on the server, never from the browser.
import ShareManagement from "@/components/shares/share-management";
import { AccessNotice } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function SharesPage({ params }: { params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const { context } = await loadBuildingPage(buildingId);
  if (!context) return null;

  if (context.role !== "BUILDING_ADMIN" && context.role !== "TREASURER") {
    return (
      <AccessNotice
        title="Apartment shares not available"
        message="Only building administrators and treasurers can view contribution shares."
        backHref="/dashboard"
        backLabel="Back to dashboard"
      />
    );
  }

  return <ShareManagement buildingId={buildingId} buildingName={context.building.name} role={context.role} />;
}
