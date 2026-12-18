// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { MERGE_CONFLICT_AGAINST, MERGE_CONFLICT_KEPT, MERGE_CONFLICT_RULED_BY, MERGE_CONFLICT_STATE } from './mergeConflict.constants.js';

export const MergeConflictSchemaBase = z.object({
  id: z.number().int(),
  thread_id: z.number().int(),
  folder_id: z.number().int(),
  worktree_id: z.number().int(),
  against: z.enum(MERGE_CONFLICT_AGAINST),
  otherThread_id: z.number().int().nullable(),
  branch: z.string(),
  files: z.string(),
  oursSha: z.string(),
  theirsSha: z.string().nullable(),
  state: z.enum(MERGE_CONFLICT_STATE),
  note: z.string().nullable(),
  resolvedAt: z.coerce.date().nullable(),
  resolutionSha: z.string().nullable(),
  kept: z.enum(MERGE_CONFLICT_KEPT).nullable(),
  whatKept: z.string().nullable(),
  reasoning: z.string().nullable(),
  reportedBy_id: z.number().int().nullable(),
  asked: z.string().nullable(),
  askedAt: z.coerce.date().nullable(),
  ruling: z.string().nullable(),
  rulingReason: z.string().nullable(),
  ruledBy: z.enum(MERGE_CONFLICT_RULED_BY).nullable(),
  decision_id: z.number().int().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const MergeConflictPublicSchemaBase = MergeConflictSchemaBase.pick({
  id: true,
});

export const MergeConflictCreateSchemaBase = MergeConflictSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const MergeConflictUpdateSchemaBase = MergeConflictCreateSchemaBase.partial();

export const MergeConflictQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
