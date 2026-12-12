// Connection module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ConnectionEvents {
  'connection.created': { id: number; actor?: number };
  'connection.removed': { id: number; actor?: number };
}
