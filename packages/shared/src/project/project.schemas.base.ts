// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { PROJECT_KIND } from './project.constants.js';

export const ProjectSchemaBase = z.object({
  id: z.number().int(),
  name: z.string(),
  description: z.string().nullable(),
  organisation_id: z.number().int().nullable(),
  assemblesInstructions: z.boolean().default(false),
  requestsNeedApproval: z.boolean().default(true),
  alertsOnRequests: z.boolean().default(true),
  alertsOnChanges: z.boolean().default(false),
  keepsCheckoutCurrent: z.boolean().default(true),
  kind: z.enum(PROJECT_KIND).default('repo'),
  parent_id: z.number().int().nullable(),
  aliases: z.string().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const ProjectPublicSchemaBase = ProjectSchemaBase.pick({
  id: true,
});

export const ProjectCreateSchemaBase = ProjectSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const ProjectUpdateSchemaBase = ProjectCreateSchemaBase.partial();

export const ProjectQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'name', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
