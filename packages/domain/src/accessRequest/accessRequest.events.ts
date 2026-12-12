// AccessRequest module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface AccessRequestEvents {
  'accessRequest.created': { id: number; actor?: number };
  'accessRequest.removed': { id: number; actor?: number };
}
