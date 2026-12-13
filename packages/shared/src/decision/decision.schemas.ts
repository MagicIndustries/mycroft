import type { z } from 'zod';
import {
  DecisionSchemaBase,
  DecisionPublicSchemaBase,
  DecisionCreateSchemaBase,
  DecisionUpdateSchemaBase,
  DecisionQuerySchemaBase,
} from './decision.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. DecisionSchemaBase.extend({...})).

export const DecisionSchema = DecisionSchemaBase;
export type Decision = z.infer<typeof DecisionSchema>;

export const DecisionPublicSchema = DecisionPublicSchemaBase;
export type DecisionPublic = z.infer<typeof DecisionPublicSchema>;

export const DecisionCreateSchema = DecisionCreateSchemaBase;
export type DecisionCreate = z.infer<typeof DecisionCreateSchema>;

export const DecisionUpdateSchema = DecisionUpdateSchemaBase;
export type DecisionUpdate = z.infer<typeof DecisionUpdateSchema>;

export const DecisionQuerySchema = DecisionQuerySchemaBase;
export type DecisionQuery = z.infer<typeof DecisionQuerySchema>;
