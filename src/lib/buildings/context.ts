// Building context for pages (Server Components). Cached per request, so the layout
// and the page share one database lookup.
import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/dal";
import { getBuildingContext } from "./access";

export const loadBuildingPage = cache(async (buildingId: string) => {
  const user = await requireUser(); // redirects to /login when signed out
  const context = await getBuildingContext(String(user.id), buildingId);
  return { user, context };
});
