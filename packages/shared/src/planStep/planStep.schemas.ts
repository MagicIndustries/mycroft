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
// The repos the step's work touches, by name, when Mycroft's core runs the
// plan; null for a step run as a thread of its own.
const repos = z.array(z.string().max(255)).nullable();
// Skills from Mycroft's library the step's worker reads first, by name.
const skills = z.array(z.string().max(120)).nullable();

export const PlanStepSchema = PlanStepSchemaBase.extend({ dependsOn, repos, skills });
export type PlanStep = z.infer<typeof PlanStepSchema>;

export const PlanStepPublicSchema = PlanStepPublicSchemaBase;
export type PlanStepPublic = z.infer<typeof PlanStepPublicSchema>;

export const PlanStepCreateSchema = PlanStepCreateSchemaBase.extend({ dependsOn, repos, skills });
export type PlanStepCreate = z.infer<typeof PlanStepCreateSchema>;

export const PlanStepUpdateSchema = PlanStepUpdateSchemaBase.extend({
  dependsOn: dependsOn.optional(),
  repos: repos.optional(),
  skills: skills.optional(),
});
export type PlanStepUpdate = z.infer<typeof PlanStepUpdateSchema>;

export const PlanStepQuerySchema = PlanStepQuerySchemaBase;
export type PlanStepQuery = z.infer<typeof PlanStepQuerySchema>;
