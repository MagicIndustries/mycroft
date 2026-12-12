// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { SECRET_LEVEL } from './secret.constants.js';

export const SecretSchemaBase = z.object({
  id: z.number().int(),
  name: z.string(),
  level: z.enum(SECRET_LEVEL),
  organisation_id: z.number().int().nullable(),
  service_id: z.number().int(),
  environment_id: z.number().int().nullable(),
  project_id: z.number().int().nullable(),
  description: z.string().nullable(),
  provider: z.string(),
  ref: z.string(),
  rotatedAt: z.coerce.date().nullable(),
  retiredAt: z.coerce.date().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const SecretPublicSchemaBase = SecretSchemaBase.pick({
  id: true,
});

export const SecretCreateSchemaBase = SecretSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const SecretUpdateSchemaBase = SecretCreateSchemaBase.partial();

export const SecretQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'name', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
