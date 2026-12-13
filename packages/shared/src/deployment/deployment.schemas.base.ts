// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { DEPLOYMENT_STATE } from './deployment.constants.js';

export const DeploymentSchemaBase = z.object({
  id: z.number().int(),
  target_id: z.number().int(),
  ref: z.string(),
  releaseId: z.string().nullable(),
  state: z.enum(DEPLOYMENT_STATE),
  fromSession_id: z.number().int().nullable(),
  reason: z.string().nullable(),
  log: z.string().nullable(),
  decidedAt: z.coerce.date().nullable(),
  startedAt: z.coerce.date().nullable(),
  finishedAt: z.coerce.date().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const DeploymentPublicSchemaBase = DeploymentSchemaBase.pick({
  id: true,
});

export const DeploymentCreateSchemaBase = DeploymentSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const DeploymentUpdateSchemaBase = DeploymentCreateSchemaBase.partial();

export const DeploymentQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
