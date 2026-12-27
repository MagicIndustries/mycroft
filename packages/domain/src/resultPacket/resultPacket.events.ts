// ResultPacket module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ResultPacketEvents {
  'resultPacket.created': { id: number; actor?: number };
  'resultPacket.removed': { id: number; actor?: number };
}
