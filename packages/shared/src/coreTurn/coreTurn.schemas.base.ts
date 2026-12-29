// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { CORE_TURN_TRIGGER } from './coreTurn.constants.js';

export const CoreTurnSchemaBase = z.object({
  id: z.number().int(),
  thread_id: z.number().int(),
  trigger: z.enum(CORE_TURN_TRIGGER),
  entry_id: z.number().int().nullable(),
  action: z.string(),
  understood: z.string(),
  reply: z.string(),
  calls: z.unknown(),
  model: z.string(),
  ok: z.boolean().default(false),
  durationMs: z.number().int(),
  skill: z.string().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const CoreTurnPublicSchemaBase = CoreTurnSchemaBase.pick({
  id: true,
});

export const CoreTurnCreateSchemaBase = CoreTurnSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const CoreTurnUpdateSchemaBase = CoreTurnCreateSchemaBase.partial();

export const CoreTurnQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
