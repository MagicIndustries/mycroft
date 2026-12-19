// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { OWN_CALL_JOB } from './ownCall.constants.js';

export const OwnCallSchemaBase = z.object({
  id: z.number().int(),
  job: z.enum(OWN_CALL_JOB),
  model: z.string(),
  ok: z.boolean().default(false),
  durationMs: z.number().int(),
  tokensInput: z.number().int(),
  tokensCacheWrite: z.number().int(),
  tokensCacheRead: z.number().int(),
  tokensOutput: z.number().int(),
  costMicros: z.number().int().nullable(),
  error: z.string().nullable(),
  thread_id: z.number().int().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const OwnCallPublicSchemaBase = OwnCallSchemaBase.pick({
  id: true,
});

export const OwnCallCreateSchemaBase = OwnCallSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const OwnCallUpdateSchemaBase = OwnCallCreateSchemaBase.partial();

export const OwnCallQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
