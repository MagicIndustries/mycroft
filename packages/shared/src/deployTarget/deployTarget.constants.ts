// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the deployTarget table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const DEPLOY_TARGET_ADAPTER = [
  'githubBranch',
  'releaseScript',
  'script',
  'ansible',
] as const;
export type DeployTargetAdapter = (typeof DEPLOY_TARGET_ADAPTER)[number];
