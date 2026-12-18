// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { RISK_CHECK_CHECK, RISK_CHECK_DECIDED_BY, RISK_CHECK_VERDICT } from './riskCheck.constants.js';

export const RiskCheckSchemaBase = z.object({
  id: z.number().int(),
  session_id: z.number().int(),
  rule_id: z.number().int().nullable(),
  tool: z.string(),
  action: z.string(),
  check: z.enum(RISK_CHECK_CHECK),
  verdict: z.enum(RISK_CHECK_VERDICT),
  decidedBy: z.enum(RISK_CHECK_DECIDED_BY).nullable(),
  note: z.string().nullable(),
  approval_id: z.number().int().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const RiskCheckPublicSchemaBase = RiskCheckSchemaBase.pick({
  id: true,
});

export const RiskCheckCreateSchemaBase = RiskCheckSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const RiskCheckUpdateSchemaBase = RiskCheckCreateSchemaBase.partial();

export const RiskCheckQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
