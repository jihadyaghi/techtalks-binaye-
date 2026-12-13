// Shared access check for the payment pages. The API enforces the same rules on every request.
import "server-only";
import { loadBuildingPage } from "@/lib/buildings/context";
import { getPaymentPagePermissions } from "@/lib/payments/service";

export async function loadPaymentPage(buildingId: string) {
  const { user, context } = await loadBuildingPage(buildingId);
  if (!context) return null;
  const permissions = await getPaymentPagePermissions(buildingId, String(user.id));
  return { user, context, permissions };
}
