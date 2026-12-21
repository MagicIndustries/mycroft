// MessageRoute module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface MessageRouteEvents {
  'messageRoute.created': { id: number; actor?: number };
  'messageRoute.removed': { id: number; actor?: number };
}
