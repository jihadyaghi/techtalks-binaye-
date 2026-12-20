// /apartments/:apartmentId/residents — older address, kept for existing links and bookmarks.
// The page now lives inside its building: /buildings/:buildingId/apartments/:apartmentId/residents
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/dal";
import { getApartmentAccess } from "@/lib/assignments/access";
import { ApiError } from "@/lib/assignments/errors";
import { isPositiveId } from "@/lib/assignments/validation";

export default async function ApartmentResidentsRedirect({ params }: { params: Promise<{ apartmentId: string }> }) {
  const { apartmentId } = await params;
  const user = await requireUser();
  if (!isPositiveId(apartmentId)) notFound();

  let buildingId: string;
  try {
    // Only administrators of the building get an answer, so this can't be used to look up other buildings.
    ({ buildingId } = await getApartmentAccess({ id: user.id, name: user.name ?? "", isPlatformAdmin: false }, apartmentId));
  } catch (error) {
    if (error instanceof ApiError) notFound();
    throw error;
  }
  redirect(`/buildings/${buildingId}/apartments/${apartmentId}/residents`);
}
