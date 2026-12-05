// /apartments/:apartmentId/residents — manage an apartment's owners and tenants (BIN-12)
import ResidentsManager from "./ResidentsManager";

export default async function ApartmentResidentsPage({
  params,
}: {
  params: Promise<{ apartmentId: string }>;
}) {
  const { apartmentId } = await params;
  return <ResidentsManager apartmentId={apartmentId} />;
}
