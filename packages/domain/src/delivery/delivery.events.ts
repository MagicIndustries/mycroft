// Delivery module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface DeliveryEvents {
  'delivery.created': { id: number; actor?: number };
  'delivery.removed': { id: number; actor?: number };
}
