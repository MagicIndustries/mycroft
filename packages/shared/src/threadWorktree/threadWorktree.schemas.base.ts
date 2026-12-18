// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';

export const ThreadWorktreeSchemaBase = z.object({
  id: z.number().int(),
  thread_id: z.number().int(),
  folder_id: z.number().int(),
  name: z.string(),
  tree: z.string(),
  branch: z.string(),
  baseSha: z.string(),
  headSha: z.string().nullable(),
  mainSha: z.string().nullable(),
  conflicts: z.string().nullable(),
  clashes: z.string().nullable(),
  landedAt: z.coerce.date().nullable(),
  landedSha: z.string().nullable(),
  untold: z.string().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const ThreadWorktreePublicSchemaBase = ThreadWorktreeSchemaBase.pick({
  id: true,
});

export const ThreadWorktreeCreateSchemaBase = ThreadWorktreeSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const ThreadWorktreeUpdateSchemaBase = ThreadWorktreeCreateSchemaBase.partial();

export const ThreadWorktreeQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'name', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
