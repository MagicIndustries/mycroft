// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { ACCOUNT_KIND, ACCOUNT_PROVIDER, ACCOUNT_USAGE } from './account.constants.js';

export const AccountSchemaBase = z.object({
  id: z.number().int(),
  name: z.string(),
  provider: z.enum(ACCOUNT_PROVIDER),
  kind: z.enum(ACCOUNT_KIND),
  plan: z.string().nullable(),
  configDir: z.string().nullable(),
  usage: z.enum(ACCOUNT_USAGE),
  notes: z.string().nullable(),
  organisation_id: z.number().int().nullable(),
  login: z.string().nullable(),
  budgetAmount: z.number().int().nullable(),
  budgetUnit: z.string().nullable(),
  spillAt: z.number().int().nullable(),
  limitedUntil: z.coerce.date().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const AccountPublicSchemaBase = AccountSchemaBase.pick({
  id: true,
});

export const AccountCreateSchemaBase = AccountSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const AccountUpdateSchemaBase = AccountCreateSchemaBase.partial();

export const AccountQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'name', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
