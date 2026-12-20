import MembersWorkspace from "@/components/memberships/MembersWorkspace";
import { AccessNotice } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

type Props = {
  params: Promise<{
    buildingId: string;
  }>;
};

export default async function MembersPage({
  params,
}: Props) {
  const { buildingId } = await params;

  const { user, context } =
    await loadBuildingPage(buildingId);

  if (!context) {
    return null;
  }

  if (context.role !== "BUILDING_ADMIN") {
    return (
      <AccessNotice
        title="Members management not available"
        message="Only building administrators can manage building members, assigned roles and membership access."
        backHref="/dashboard/buildings"
        backLabel="Back to my buildings"
      />
    );
  }

  return (
    <MembersWorkspace
      key={buildingId}
      buildingId={buildingId}
      buildingName={context.building.name}
      currentUserId={String(user.id)}
    />
  );
}