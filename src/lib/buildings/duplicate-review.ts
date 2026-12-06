import "server-only";

import { createHash } from "node:crypto";

import type {
  DuplicateBuilding,
  DuplicateDetectionResult,
} from "./duplicates";

function normalizeCandidates(
  candidates: DuplicateBuilding[]
) {
  return candidates
    .map((candidate) => ({
      id: String(candidate.id),
      name: candidate.name,
      city: candidate.city,
      area: candidate.area,
      street: candidate.street,
      building_number:
        candidate.building_number ?? null,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function createDuplicateReviewToken(
  requestId: string,
  duplicates: DuplicateDetectionResult
): string {
  const snapshot = {
    version: 1,
    requestId: String(requestId),

    existingBuildings: normalizeCandidates(
      duplicates.existingBuildings
    ),

    pendingRequests: normalizeCandidates(
      duplicates.pendingRequests
    ),
  };

  return createHash("sha256")
    .update(JSON.stringify(snapshot), "utf8")
    .digest("hex");
}