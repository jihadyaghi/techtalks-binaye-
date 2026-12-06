import "server-only";

export const BUILDING_WORKFLOW_LOCK = {
  name: "binaye.building_approval",
  timeoutSeconds: 10,
} as const;