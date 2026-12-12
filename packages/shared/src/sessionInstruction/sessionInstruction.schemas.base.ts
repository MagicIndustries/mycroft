// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { SESSION_INSTRUCTION_HOW } from './sessionInstruction.constants.js';

export const SessionInstructionSchemaBase = z.object({
  id: z.number().int(),
  session_id: z.number().int(),
  part_id: z.number().int(),
  version: z.number().int(),
  how: z.enum(SESSION_INSTRUCTION_HOW),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  createdBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const SessionInstructionPublicSchemaBase = SessionInstructionSchemaBase.pick({
  id: true,
});

export const SessionInstructionCreateSchemaBase = SessionInstructionSchemaBase.omit({
  id: true, createdAt: true, createdBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const SessionInstructionUpdateSchemaBase = SessionInstructionCreateSchemaBase.partial();

export const SessionInstructionQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
