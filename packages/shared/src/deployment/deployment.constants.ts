// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the deployment table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const DEPLOYMENT_STATE = [
  'held',
  'queued',
  'running',
  'done',
  'failed',
  'declined',
] as const;
export type DeploymentState = (typeof DEPLOYMENT_STATE)[number];
