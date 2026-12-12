// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';

export const RepoRefSchemaBase = z.object({
  id: z.number().int(),
  folder_id: z.number().int(),
  ref: z.string(),
  sha: z.string(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const RepoRefPublicSchemaBase = RepoRefSchemaBase.pick({
  id: true,
});

export const RepoRefCreateSchemaBase = RepoRefSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const RepoRefUpdateSchemaBase = RepoRefCreateSchemaBase.partial();

export const RepoRefQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
