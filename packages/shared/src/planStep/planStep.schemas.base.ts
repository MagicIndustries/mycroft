// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { PLAN_STEP_STATE } from './planStep.constants.js';

export const PlanStepSchemaBase = z.object({
  id: z.number().int(),
  plan_id: z.number().int(),
  key: z.string().max(64),
  title: z.string().max(200),
  ask: z.string(),
  purpose: z.string().max(32).nullable(),
  model: z.string().max(64).nullable(),
  dependsOn: z.unknown(),
  repos: z.unknown().nullable(),
  skills: z.unknown().nullable(),
  state: z.enum(PLAN_STEP_STATE),
  thread_id: z.number().int().nullable(),
  result: z.string().nullable(),
  position: z.number().int(),
  startedAt: z.coerce.date().nullable(),
  finishedAt: z.coerce.date().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const PlanStepPublicSchemaBase = PlanStepSchemaBase.pick({
  id: true,
});

export const PlanStepCreateSchemaBase = PlanStepSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const PlanStepUpdateSchemaBase = PlanStepCreateSchemaBase.partial();

export const PlanStepQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'title', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
