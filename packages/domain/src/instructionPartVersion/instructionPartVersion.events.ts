// InstructionPartVersion module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface InstructionPartVersionEvents {
  'instructionPartVersion.created': { id: number; actor?: number };
  'instructionPartVersion.removed': { id: number; actor?: number };
}
