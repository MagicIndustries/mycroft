// InstructionPart module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface InstructionPartEvents {
  'instructionPart.created': { id: number; actor?: number };
  'instructionPart.removed': { id: number; actor?: number };
}
