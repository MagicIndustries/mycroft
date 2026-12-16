// OrchestratorAction module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface OrchestratorActionEvents {
  'orchestratorAction.created': { id: number; actor?: number };
  'orchestratorAction.removed': { id: number; actor?: number };
}
