// BusMessage module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface BusMessageEvents {
  'busMessage.created': { id: number; actor?: number };
  'busMessage.removed': { id: number; actor?: number };
}
