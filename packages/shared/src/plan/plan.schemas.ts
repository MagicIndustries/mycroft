import type { z } from 'zod';
import {
  PlanSchemaBase,
  PlanPublicSchemaBase,
  PlanCreateSchemaBase,
  PlanUpdateSchemaBase,
  PlanQuerySchemaBase,
} from './plan.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. PlanSchemaBase.extend({...})).

export const PlanSchema = PlanSchemaBase;
export type Plan = z.infer<typeof PlanSchema>;

export const PlanPublicSchema = PlanPublicSchemaBase;
export type PlanPublic = z.infer<typeof PlanPublicSchema>;

export const PlanCreateSchema = PlanCreateSchemaBase;
export type PlanCreate = z.infer<typeof PlanCreateSchema>;

export const PlanUpdateSchema = PlanUpdateSchemaBase;
export type PlanUpdate = z.infer<typeof PlanUpdateSchema>;

export const PlanQuerySchema = PlanQuerySchemaBase;
export type PlanQuery = z.infer<typeof PlanQuerySchema>;
