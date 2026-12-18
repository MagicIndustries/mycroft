import type { z } from 'zod';
import type { RefinementCtx } from 'zod';
import {
  RiskRuleSchemaBase,
  RiskRulePublicSchemaBase,
  RiskRuleCreateSchemaBase,
  RiskRuleUpdateSchemaBase,
  RiskRuleQuerySchemaBase,
} from './riskRule.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. RiskRuleSchemaBase.extend({...})).

export const RiskRuleSchema = RiskRuleSchemaBase;
export type RiskRule = z.infer<typeof RiskRuleSchema>;

export const RiskRulePublicSchema = RiskRulePublicSchemaBase;
export type RiskRulePublic = z.infer<typeof RiskRulePublicSchema>;

// A rule whose pattern does not compile would match nothing and hold nothing,
// silently. It is refused when the rule is saved instead.
function compiles(
  value: { pattern?: string | undefined; tool?: string | null | undefined },
  ctx: RefinementCtx,
) {
  for (const field of ['pattern', 'tool'] as const) {
    const text = value[field];
    if (typeof text !== 'string' || text === '') continue;
    try {
      new RegExp(text, 'i');
    } catch (error) {
      ctx.addIssue({
        code: 'custom',
        path: [field],
        message: `Not a regular expression: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }
}

export const RiskRuleCreateSchema = RiskRuleCreateSchemaBase.superRefine(compiles);
export type RiskRuleCreate = z.infer<typeof RiskRuleCreateSchema>;

export const RiskRuleUpdateSchema = RiskRuleUpdateSchemaBase.superRefine(compiles);
export type RiskRuleUpdate = z.infer<typeof RiskRuleUpdateSchema>;

export const RiskRuleQuerySchema = RiskRuleQuerySchemaBase;
export type RiskRuleQuery = z.infer<typeof RiskRuleQuerySchema>;
