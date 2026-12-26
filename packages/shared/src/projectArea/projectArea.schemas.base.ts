// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { PROJECT_AREA_SOURCE, PROJECT_AREA_STATUS, PROJECT_AREA_WHAT } from './projectArea.constants.js';

export const ProjectAreaSchemaBase = z.object({
  id: z.number().int(),
  project_id: z.number().int(),
  repo_id: z.number().int(),
  path: z.string(),
  what: z.enum(PROJECT_AREA_WHAT),
  source: z.enum(PROJECT_AREA_SOURCE),
  status: z.enum(PROJECT_AREA_STATUS),
  note: z.string().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const ProjectAreaPublicSchemaBase = ProjectAreaSchemaBase.pick({
  id: true,
});

export const ProjectAreaCreateSchemaBase = ProjectAreaSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const ProjectAreaUpdateSchemaBase = ProjectAreaCreateSchemaBase.partial();

export const ProjectAreaQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
