// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { THREAD_NUDGE_KIND, THREAD_NUDGE_OUTCOME, THREAD_NUDGE_PURPOSE, THREAD_NUDGE_RELATION, THREAD_NUDGE_SOURCE } from './threadNudge.constants.js';

export const ThreadNudgeSchemaBase = z.object({
  id: z.number().int(),
  thread_id: z.number().int(),
  kind: z.enum(THREAD_NUDGE_KIND),
  source: z.enum(THREAD_NUDGE_SOURCE),
  title: z.string(),
  relation: z.enum(THREAD_NUDGE_RELATION).nullable(),
  reason: z.string().nullable(),
  draft: z.string(),
  carried: z.unknown().nullable(),
  outcome: z.enum(THREAD_NUDGE_OUTCOME),
  child_id: z.number().int().nullable(),
  session_id: z.number().int().nullable(),
  model: z.string().nullable(),
  purpose: z.enum(THREAD_NUDGE_PURPOSE).nullable(),
  resultWakes: z.boolean().default(false),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const ThreadNudgePublicSchemaBase = ThreadNudgeSchemaBase.pick({
  id: true,
});

export const ThreadNudgeCreateSchemaBase = ThreadNudgeSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const ThreadNudgeUpdateSchemaBase = ThreadNudgeCreateSchemaBase.partial();

export const ThreadNudgeQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'title', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
