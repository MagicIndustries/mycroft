// DeployTarget module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface DeployTargetEvents {
  'deployTarget.created': { id: number; actor?: number };
  'deployTarget.removed': { id: number; actor?: number };
}
