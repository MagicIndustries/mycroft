import type { z } from 'zod';
import {
  ModelPreferenceSchemaBase,
  ModelPreferencePublicSchemaBase,
  ModelPreferenceCreateSchemaBase,
  ModelPreferenceUpdateSchemaBase,
  ModelPreferenceQuerySchemaBase,
} from './modelPreference.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ModelPreferenceSchemaBase.extend({...})).

export const ModelPreferenceSchema = ModelPreferenceSchemaBase;
export type ModelPreference = z.infer<typeof ModelPreferenceSchema>;

export const ModelPreferencePublicSchema = ModelPreferencePublicSchemaBase;
export type ModelPreferencePublic = z.infer<typeof ModelPreferencePublicSchema>;

export const ModelPreferenceCreateSchema = ModelPreferenceCreateSchemaBase;
export type ModelPreferenceCreate = z.infer<typeof ModelPreferenceCreateSchema>;

export const ModelPreferenceUpdateSchema = ModelPreferenceUpdateSchemaBase;
export type ModelPreferenceUpdate = z.infer<typeof ModelPreferenceUpdateSchema>;

export const ModelPreferenceQuerySchema = ModelPreferenceQuerySchemaBase;
export type ModelPreferenceQuery = z.infer<typeof ModelPreferenceQuerySchema>;
