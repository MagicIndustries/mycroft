// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { DECISION_KIND, DECISION_REVIEW, DECISION_SCOPE } from './decision.constants.js';

export const DecisionSchemaBase = z.object({
  id: z.number().int(),
  project_id: z.number().int().nullable(),
  title: z.string(),
  kind: z.enum(DECISION_KIND),
  context: z.string().nullable(),
  decision: z.string(),
  consequences: z.string().nullable(),
  source: z.string().nullable(),
  fromSession_id: z.number().int().nullable(),
  review: z.enum(DECISION_REVIEW),
  reviewNote: z.string().nullable(),
  reviewedAt: z.coerce.date().nullable(),
  scope: z.enum(DECISION_SCOPE).default('project'),
  scopeAsked: z.enum(DECISION_SCOPE).nullable(),
  thread_id: z.number().int().nullable(),
  folder_id: z.number().int().nullable(),
  collectedAt: z.coerce.date().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const DecisionPublicSchemaBase = DecisionSchemaBase.pick({
  id: true,
});

export const DecisionCreateSchemaBase = DecisionSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const DecisionUpdateSchemaBase = DecisionCreateSchemaBase.partial();

export const DecisionQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'title', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
