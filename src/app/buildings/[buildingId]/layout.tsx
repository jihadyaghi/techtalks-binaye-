// Every page under /buildings/:buildingId shares the dashboard frame and a building access check.
import BuildingShell from "@/components/buildings/BuildingShell";
import { AccessNotice } from "@/components/ui/states";
import { loadBuildingPage } from "@/lib/buildings/context";

export default async function BuildingLayout({ children, params }: { children: React.ReactNode; params: Promise<{ buildingId: string }> }) {
  const { buildingId } = await params;
  const { user, context } = await loadBuildingPage(buildingId);

  if (!context) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-5">
        <div className="w-full">
          <AccessNotice
            title="Building not available"
            message="This building doesn't exist, isn't approved yet, or you're not an active member of it."
            backHref="/dashboard"
            backLabel="Back to dashboard"
          />
        </div>
      </main>
    );
  }

  return (
    <BuildingShell building={context.building} roles={context.roles} userName={user.name ?? user.email ?? "You"}>
      {children}
    </BuildingShell>
  );
}
