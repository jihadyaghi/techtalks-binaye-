import { redirect } from "next/navigation";
import {AccessNotice} from "@/components/ui/states";
import {loadBuildingPage} from "@/lib/buildings/context";

export default async function BuildingHome({params}: {params: Promise<{buildingId: string;}>;}) {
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
  if (context.role === "BUILDING_ADMIN" || context.role === "TREASURER") {
    redirect(`/buildings/${buildingId}/financial`);
  }
  redirect(`/buildings/${buildingId}/resident`);
}