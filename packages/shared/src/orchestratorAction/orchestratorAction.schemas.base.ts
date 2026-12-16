// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { ORCHESTRATOR_ACTION_KIND } from './orchestratorAction.constants.js';

export const OrchestratorActionSchemaBase = z.object({
  id: z.number().int(),
  kind: z.enum(ORCHESTRATOR_ACTION_KIND),
  ownThread_id: z.number().int(),
  thread_id: z.number().int().nullable(),
  session_id: z.number().int().nullable(),
  summary: z.string(),
  detail: z.unknown().nullable(),
  durationMs: z.number().int().nullable(),
  failed: z.boolean().default(false),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const OrchestratorActionPublicSchemaBase = OrchestratorActionSchemaBase.pick({
  id: true,
});

export const OrchestratorActionCreateSchemaBase = OrchestratorActionSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const OrchestratorActionUpdateSchemaBase = OrchestratorActionCreateSchemaBase.partial();

export const OrchestratorActionQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
