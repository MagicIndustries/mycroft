// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { WORK_ITEM_STATE } from './workItem.constants.js';

export const WorkItemSchemaBase = z.object({
  id: z.number().int(),
  thread_id: z.number().int(),
  title: z.string(),
  order: z.unknown(),
  state: z.enum(WORK_ITEM_STATE),
  worker: z.string(),
  session_id: z.number().int().nullable(),
  packet_id: z.number().int().nullable(),
  replaces_id: z.number().int().nullable(),
  workThread_id: z.number().int().nullable(),
  planStep_id: z.number().int().nullable(),
  restarts: z.number().int().default(0),
  setAside: z.unknown().nullable(),
  note: z.string().nullable(),
  startedAt: z.coerce.date().nullable(),
  finishedAt: z.coerce.date().nullable(),
  toldAt: z.coerce.date().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const WorkItemPublicSchemaBase = WorkItemSchemaBase.pick({
  id: true,
});

export const WorkItemCreateSchemaBase = WorkItemSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const WorkItemUpdateSchemaBase = WorkItemCreateSchemaBase.partial();

export const WorkItemQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'title', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
