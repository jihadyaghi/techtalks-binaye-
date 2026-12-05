// /dashboard — the signed-in user's workspace. Buildings come from the database (team roles tables).
import { listUserBuildings } from "@/lib/buildings/access";
import { requireUser } from "@/lib/dal";
import DashboardClient from "./DashboardClient";

export default async function DashboardPage() {
  const user = await requireUser();
  const buildings = await listUserBuildings(String(user.id));
  return <DashboardClient userName={user.name ?? user.email ?? "You"} buildings={buildings} />;
}
