// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the sessionInstruction table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const SESSION_INSTRUCTION_HOW = ['start', 'asked'] as const;
export type SessionInstructionHow = (typeof SESSION_INSTRUCTION_HOW)[number];
