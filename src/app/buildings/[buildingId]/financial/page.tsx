import FinancialDashboard from "@/components/financial/FinancialDashboard";
import {AccessNotice} from "@/components/ui/states";
import {loadBuildingPage} from "@/lib/buildings/context";

type Props = {
  params: Promise<{buildingId: string;}>;
};
export default async function FinancialPage({params}: Props) {
  const { buildingId } = await params;
  const { context } = await loadBuildingPage(buildingId);
  if (!context) {
    return null;
  }

  const canViewFinancialDashboard = context.role === "BUILDING_ADMIN" || context.role === "TREASURER";
  if (!canViewFinancialDashboard) {
    return (
      <AccessNotice
        title="Financial overview not available"
        message="Only building administrators and treasurers can view the building financial dashboard. Residents can access their own apartment financial information."
        backHref="/dashboard/buildings"
        backLabel="Back to my buildings"/>
    );
  }
  return (
    <FinancialDashboard
      key={buildingId}
      buildingId={buildingId}
      buildingName={context.building.name}/>
  );
}