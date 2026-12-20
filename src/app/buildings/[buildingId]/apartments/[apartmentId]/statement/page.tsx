import ApartmentStatementWorkspace from "@/components/statements/ApartmentStatementWorkspace";
import {AccessNotice} from "@/components/ui/states";
import {loadBuildingPage} from "@/lib/buildings/context";

type Props = {
  params: Promise<{
    buildingId: string;
    apartmentId: string;
  }>;
};
export default async function ApartmentStatementPage({params}: Props) {
  const {buildingId,apartmentId} = await params;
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
  const isManagement = context.role === "BUILDING_ADMIN" || context.role === "TREASURER";
  return (
    <ApartmentStatementWorkspace
      key={`${buildingId}:${apartmentId}`}
      buildingId={buildingId}
      buildingName={context.building.name}
      apartmentId={apartmentId}
      isManagement={isManagement}/>
  );
}