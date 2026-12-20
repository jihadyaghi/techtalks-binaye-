import { redirect } from "next/navigation";
import ResidentDashboard from "@/components/resident/ResidentDashboard";
import {AccessNotice} from "@/components/ui/states";
import {loadBuildingPage} from "@/lib/buildings/context";

type Props = {
  params: Promise<{buildingId: string;}>;
};
export default async function ResidentPage({params}: Props) {
  const { buildingId } = await params;
  const { context } = await loadBuildingPage(buildingId);
  if (!context) {
    return (
      <AccessNotice
        title="Building not available"
        message="You do not have access to this building."
        backHref="/dashboard/buildings"
        backLabel="Back to my buildings"/>
    );
  }
  // Managers without the resident role have no apartment of their own to show.
  if (!context.roles.includes("RESIDENT")) {
    redirect(`/buildings/${buildingId}/financial`);
  }
  return (
    <ResidentDashboard
      key={buildingId}
      buildingId={buildingId}
      buildingName={context.building.name}/>
  );
}