// Share item validation, used by the editor (instant feedback) and the backend (the real check).
import { formatPercentage, hundredPercent, parsePercentage } from "./decimal";
import type { ApartmentForShares, ShareIssue, ShareValidationResult } from "./types";

export type ShareValidationOptions = {
  decimalPlaces: number;
  allowZeroShares: boolean;
  /** Approval: every eligible apartment of the building must have a share (BR-06). */
  requireAllEligibleApartments: boolean;
  /** Approval: the total must be exactly 100 (BR-05). */
  requireTotalToEqual100: boolean;
};

export function validateShareItems(
  buildingId: string,
  apartments: readonly ApartmentForShares[],
  items: readonly { apartmentId: string; percentage: string }[],
  options: ShareValidationOptions,
): ShareValidationResult {
  const issues: ShareIssue[] = [];
  const byId = new Map(apartments.map((apartment) => [String(apartment.id), apartment]));
  const seen = new Set<string>();
  const max = hundredPercent(options.decimalPlaces);
  let total = BigInt(0);

  for (const item of items) {
    const apartment = byId.get(String(item.apartmentId));
    const label = apartment ? `Apartment ${apartment.apartmentNumber}` : `Apartment #${item.apartmentId}`;

    if (seen.has(item.apartmentId)) {
      issues.push({ code: "DUPLICATE_APARTMENT", apartmentId: item.apartmentId, message: `${label} appears more than once.` });
      continue;
    }
    seen.add(item.apartmentId);

    if (!apartment) {
      issues.push({ code: "UNKNOWN_APARTMENT", apartmentId: item.apartmentId, message: `${label} doesn't exist.` });
    } else if (String(apartment.buildingId) !== String(buildingId)) {
      issues.push({ code: "OTHER_BUILDING", apartmentId: item.apartmentId, message: `${label} belongs to another building.` });
    } else if (!apartment.eligible) {
      issues.push({ code: "INELIGIBLE_APARTMENT", apartmentId: item.apartmentId, message: `${label} is not active, so it can't have a share.` });
    }

    const units = parsePercentage(String(item.percentage), options.decimalPlaces);
    if (units === null) {
      issues.push({ code: "INVALID_PERCENTAGE", apartmentId: item.apartmentId, message: `${label}: enter a number from 0 to 100 with at most ${options.decimalPlaces} decimal places.` });
      continue;
    }
    if (units > max) {
      issues.push({ code: "PERCENTAGE_TOO_HIGH", apartmentId: item.apartmentId, message: `${label}: a share can't be more than 100%.` });
      continue;
    }
    if (units === BigInt(0) && !options.allowZeroShares) {
      issues.push({ code: "ZERO_SHARE", apartmentId: item.apartmentId, message: `${label}: each share must be greater than 0%.` });
    }
    total += units;
  }

  if (options.requireAllEligibleApartments) {
    for (const apartment of apartments) {
      if (String(apartment.buildingId) === String(buildingId) && apartment.eligible && !seen.has(String(apartment.id))) {
        issues.push({ code: "MISSING_APARTMENT", apartmentId: String(apartment.id), message: `Apartment ${apartment.apartmentNumber} needs a share.` });
      }
    }
  }

  if (options.requireTotalToEqual100 && total !== max) {
    issues.push({ code: "TOTAL_NOT_100", message: `Total contribution is ${formatPercentage(total, options.decimalPlaces)}%. The shares must equal exactly 100%.` });
  }

  return { valid: issues.length === 0, issues, total: formatPercentage(total, options.decimalPlaces) };
}
