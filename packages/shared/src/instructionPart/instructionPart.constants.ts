// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the instructionPart table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const INSTRUCTION_PART_KIND = [
  'rule',
  'notes',
  'reference',
  'skill',
  'agent',
  'playbook',
] as const;
export type InstructionPartKind = (typeof INSTRUCTION_PART_KIND)[number];

export const INSTRUCTION_PART_LAYER = [
  'instance',
  'organisation',
  'repoType',
  'project',
  'role',
] as const;
export type InstructionPartLayer = (typeof INSTRUCTION_PART_LAYER)[number];
