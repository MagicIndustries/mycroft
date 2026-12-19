import type { z } from 'zod';
import {
  ModelTrialSchemaBase,
  ModelTrialPublicSchemaBase,
  ModelTrialCreateSchemaBase,
  ModelTrialUpdateSchemaBase,
  ModelTrialQuerySchemaBase,
} from './modelTrial.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ModelTrialSchemaBase.extend({...})).

export const ModelTrialSchema = ModelTrialSchemaBase;
export type ModelTrial = z.infer<typeof ModelTrialSchema>;

export const ModelTrialPublicSchema = ModelTrialPublicSchemaBase;
export type ModelTrialPublic = z.infer<typeof ModelTrialPublicSchema>;

export const ModelTrialCreateSchema = ModelTrialCreateSchemaBase;
export type ModelTrialCreate = z.infer<typeof ModelTrialCreateSchema>;

export const ModelTrialUpdateSchema = ModelTrialUpdateSchemaBase;
export type ModelTrialUpdate = z.infer<typeof ModelTrialUpdateSchema>;

export const ModelTrialQuerySchema = ModelTrialQuerySchemaBase;
export type ModelTrialQuery = z.infer<typeof ModelTrialQuerySchema>;
