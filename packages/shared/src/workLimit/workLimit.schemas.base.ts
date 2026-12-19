// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { WORK_LIMIT_KIND, WORK_LIMIT_SOURCE, WORK_LIMIT_STATUS } from './workLimit.constants.js';

export const WorkLimitSchemaBase = z.object({
  id: z.number().int(),
  name: z.string(),
  kind: z.enum(WORK_LIMIT_KIND),
  amount: z.number().int(),
  status: z.enum(WORK_LIMIT_STATUS),
  source: z.enum(WORK_LIMIT_SOURCE),
  reason: z.string().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const WorkLimitPublicSchemaBase = WorkLimitSchemaBase.pick({
  id: true,
});

export const WorkLimitCreateSchemaBase = WorkLimitSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const WorkLimitUpdateSchemaBase = WorkLimitCreateSchemaBase.partial();

export const WorkLimitQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'name', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
