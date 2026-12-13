import "server-only";

export const BUILDING_WORKFLOW_LOCK = {
  name: "binaye.building_approval",
  timeoutSeconds: 10,
} as const;

/**
 * Per-building financial lock (MySQL named lock, max 64 chars). Every operation that changes confirmed
 * balances — payment approval, reversal approval, payment submission — runs while holding it, so two
 * approvals in the same building can never both consume the same outstanding amount. Monthly Dues and
 * Expense approvals should take the same lock when they change issued financial records.
 */
export function buildingFinanceLock(buildingId: string) {
  return { name: `binaye.finance.building.${buildingId}`, timeoutSeconds: 10 } as const;
}
