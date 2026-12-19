// NodeLoad module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface NodeLoadEvents {
  'nodeLoad.created': { id: number; actor?: number };
  'nodeLoad.removed': { id: number; actor?: number };
}
