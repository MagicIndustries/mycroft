import { z } from 'zod';
import {
  PlanStepSchemaBase,
  PlanStepPublicSchemaBase,
  PlanStepCreateSchemaBase,
  PlanStepUpdateSchemaBase,
  PlanStepQuerySchemaBase,
} from './planStep.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. PlanStepSchemaBase.extend({...})).

// The keys of the steps this one waits for.
const dependsOn = z.array(z.string().max(64));

export const PlanStepSchema = PlanStepSchemaBase.extend({ dependsOn });
export type PlanStep = z.infer<typeof PlanStepSchema>;

export const PlanStepPublicSchema = PlanStepPublicSchemaBase;
export type PlanStepPublic = z.infer<typeof PlanStepPublicSchema>;

export const PlanStepCreateSchema = PlanStepCreateSchemaBase.extend({ dependsOn });
export type PlanStepCreate = z.infer<typeof PlanStepCreateSchema>;

export const PlanStepUpdateSchema = PlanStepUpdateSchemaBase.extend({
  dependsOn: dependsOn.optional(),
});
export type PlanStepUpdate = z.infer<typeof PlanStepUpdateSchema>;

export const PlanStepQuerySchema = PlanStepQuerySchemaBase;
export type PlanStepQuery = z.infer<typeof PlanStepQuerySchema>;
