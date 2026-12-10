// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { PARKED_ITEM_STATUS, PARKED_ITEM_TRIGGER } from './parkedItem.constants.js';

export const ParkedItemSchemaBase = z.object({
  id: z.number().int(),
  session_id: z.number().int(),
  note: z.string(),
  trigger: z.enum(PARKED_ITEM_TRIGGER),
  status: z.enum(PARKED_ITEM_STATUS),
  dueAt: z.coerce.date().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const ParkedItemPublicSchemaBase = ParkedItemSchemaBase.pick({
  id: true,
});

export const ParkedItemCreateSchemaBase = ParkedItemSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const ParkedItemUpdateSchemaBase = ParkedItemCreateSchemaBase.partial();

export const ParkedItemQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
