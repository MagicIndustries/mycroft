// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { MODEL_PREFERENCE_BASIS, MODEL_PREFERENCE_PURPOSE, MODEL_PREFERENCE_SOURCE, MODEL_PREFERENCE_STATUS } from './modelPreference.constants.js';

export const ModelPreferenceSchemaBase = z.object({
  id: z.number().int(),
  purpose: z.enum(MODEL_PREFERENCE_PURPOSE),
  model_id: z.number().int(),
  tier: z.number().int(),
  status: z.enum(MODEL_PREFERENCE_STATUS),
  source: z.enum(MODEL_PREFERENCE_SOURCE),
  basis: z.enum(MODEL_PREFERENCE_BASIS),
  notes: z.string().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const ModelPreferencePublicSchemaBase = ModelPreferenceSchemaBase.pick({
  id: true,
});

export const ModelPreferenceCreateSchemaBase = ModelPreferenceSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const ModelPreferenceUpdateSchemaBase = ModelPreferenceCreateSchemaBase.partial();

export const ModelPreferenceQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
