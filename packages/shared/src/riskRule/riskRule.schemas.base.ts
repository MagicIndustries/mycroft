// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { RISK_RULE_CATEGORY, RISK_RULE_CHECK, RISK_RULE_SOURCE, RISK_RULE_STATUS } from './riskRule.constants.js';

export const RiskRuleSchemaBase = z.object({
  id: z.number().int(),
  name: z.string(),
  category: z.enum(RISK_RULE_CATEGORY),
  tool: z.string().nullable(),
  pattern: z.string(),
  project_id: z.number().int().nullable(),
  check: z.enum(RISK_RULE_CHECK),
  testCommand: z.string().nullable(),
  rank: z.number().int(),
  status: z.enum(RISK_RULE_STATUS),
  source: z.enum(RISK_RULE_SOURCE),
  reason: z.string().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const RiskRulePublicSchemaBase = RiskRuleSchemaBase.pick({
  id: true,
});

export const RiskRuleCreateSchemaBase = RiskRuleSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const RiskRuleUpdateSchemaBase = RiskRuleCreateSchemaBase.partial();

export const RiskRuleQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'name', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
