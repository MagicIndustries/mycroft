// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { DELIVERY_CHECKS, DELIVERY_REVIEW, DELIVERY_STAGE } from './delivery.constants.js';

export const DeliverySchemaBase = z.object({
  id: z.number().int(),
  thread_id: z.number().int(),
  repo: z.string().max(200),
  tree: z.string(),
  branch: z.string().max(255),
  stage: z.enum(DELIVERY_STAGE),
  headSha: z.string().max(64).nullable(),
  prNumber: z.number().int().nullable(),
  prUrl: z.string().nullable(),
  checks: z.enum(DELIVERY_CHECKS).nullable(),
  checkRuns: z.unknown().nullable(),
  reviewSha: z.string().max(64).nullable(),
  review: z.enum(DELIVERY_REVIEW).nullable(),
  reviewNotes: z.unknown().nullable(),
  rounds: z.number().int(),
  reason: z.string().nullable(),
  deliveredAt: z.coerce.date().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const DeliveryPublicSchemaBase = DeliverySchemaBase.pick({
  id: true,
});

export const DeliveryCreateSchemaBase = DeliverySchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const DeliveryUpdateSchemaBase = DeliveryCreateSchemaBase.partial();

export const DeliveryQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
