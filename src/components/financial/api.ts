import { apiRequest } from "@/lib/api/frontend-client";
import type {
  BuildingFinancialSummary,
  FinancialActivityResult,
  FinancialActivityFilters,
  ResidentApartment,
  ResidentFinancialSummary,
} from "@/lib/financial/types";
import type {ApartmentStatementResult,StatementFilters} from "@/lib/statements/types";

const base = (buildingId: string) => `/api/buildings/${encodeURIComponent(buildingId)}`;
export function fetchFinancialSummary(buildingId: string,year: number,month: number,signal?: AbortSignal) {
  const query = new URLSearchParams({year: String(year), month: String(month),});
  return apiRequest<BuildingFinancialSummary>(`${base(buildingId)}/financial-summary?${query.toString()}`, { signal });
}
export function fetchFinancialActivity(buildingId: string,filters: FinancialActivityFilters,signal?: AbortSignal) {
  const query = new URLSearchParams({
    page: String(filters.page),
    pageSize: String(filters.pageSize),
  });
  if (filters.dateFrom) {
    query.set("dateFrom", filters.dateFrom);
  }
  if (filters.dateToExclusive) {
    query.set("dateToExclusive", filters.dateToExclusive);
  }
  if (filters.type) {
    query.set("type", filters.type);
  }
  return apiRequest<FinancialActivityResult>(`${base(buildingId)}/financial-activity?${query.toString()}`, { signal });
}
export function fetchApartmentStatement(buildingId: string,apartmentId: string,filters: StatementFilters,signal?: AbortSignal) {
  const query = new URLSearchParams({
    dateFrom: filters.dateFrom,
    dateToExclusive: filters.dateToExclusive,
    page: String(filters.page),
    pageSize: String(filters.pageSize),
  });
  return apiRequest<ApartmentStatementResult>(`${base(buildingId)}/apartments/${encodeURIComponent(apartmentId)}/statement?${query.toString()}`,{ signal });
}
export function fetchResidentApartments(buildingId: string,signal?: AbortSignal) {
  return apiRequest<{ apartments: ResidentApartment[];}>(
    `${base(buildingId)}/resident/apartments`, { signal }
  );
}
export function fetchResidentFinancialSummary(buildingId: string,apartmentId?: string,signal?: AbortSignal) {
  const query = new URLSearchParams();
  if (apartmentId) {
    query.set("apartmentId", apartmentId);
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return apiRequest<ResidentFinancialSummary>(
    `${base(buildingId)}/resident/financial-summary${suffix}`, { signal }
  );
}