// Machine module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface MachineEvents {
  'machine.created': { id: number; actor?: number };
  'machine.removed': { id: number; actor?: number };
}
