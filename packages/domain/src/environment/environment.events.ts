// Environment module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface EnvironmentEvents {
  'environment.created': { id: number; actor?: number };
  'environment.removed': { id: number; actor?: number };
}
