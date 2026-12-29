// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { THREAD_KIND, THREAD_ORIGIN, THREAD_OWNER, THREAD_PURPOSE, THREAD_RELATION, THREAD_SPLIT_BY } from './thread.constants.js';

export const ThreadSchemaBase = z.object({
  id: z.number().int(),
  title: z.string(),
  titledByOperator: z.boolean().default(false),
  project_id: z.number().int().nullable(),
  standing: z.boolean().default(false),
  summary: z.string().nullable(),
  lastActivityAt: z.coerce.date(),
  closedAt: z.coerce.date().nullable(),
  parent_id: z.number().int().nullable(),
  relation: z.enum(THREAD_RELATION).nullable(),
  splitFrom: z.string().nullable(),
  splitBy: z.enum(THREAD_SPLIT_BY).nullable(),
  resultWakes: z.boolean().default(false),
  model: z.string().nullable(),
  owner: z.enum(THREAD_OWNER).default('operator'),
  pinOrder: z.number().int().nullable(),
  stoppedAt: z.coerce.date().nullable(),
  seenAt: z.coerce.date().nullable(),
  origin: z.enum(THREAD_ORIGIN).nullable(),
  origin_session_id: z.number().int().nullable(),
  purpose: z.enum(THREAD_PURPOSE).nullable(),
  kind: z.enum(THREAD_KIND).default('work'),
  helperKey: z.string().nullable(),
  attention: z.string().nullable(),
  core: z.boolean().default(false),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const ThreadPublicSchemaBase = ThreadSchemaBase.pick({
  id: true,
});

export const ThreadCreateSchemaBase = ThreadSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const ThreadUpdateSchemaBase = ThreadCreateSchemaBase.partial();

export const ThreadQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'title', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
