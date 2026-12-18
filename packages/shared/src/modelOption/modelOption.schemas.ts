import type { z } from 'zod';
import {
  ModelOptionSchemaBase,
  ModelOptionPublicSchemaBase,
  ModelOptionCreateSchemaBase,
  ModelOptionQuerySchemaBase,
} from './modelOption.schemas.base.js';
import { updateOf } from '../updateOf.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ModelOptionSchemaBase.extend({...})).

export const ModelOptionSchema = ModelOptionSchemaBase;
export type ModelOption = z.infer<typeof ModelOptionSchema>;

export const ModelOptionPublicSchema = ModelOptionPublicSchemaBase;
export type ModelOptionPublic = z.infer<typeof ModelOptionPublicSchema>;

export const ModelOptionCreateSchema = ModelOptionCreateSchemaBase;
export type ModelOptionCreate = z.infer<typeof ModelOptionCreateSchema>;

// Not the generated base: that one writes defaults over fields a PATCH left out.
export const ModelOptionUpdateSchema = updateOf(ModelOptionCreateSchemaBase);
export type ModelOptionUpdate = z.infer<typeof ModelOptionUpdateSchema>;

export const ModelOptionQuerySchema = ModelOptionQuerySchemaBase;
export type ModelOptionQuery = z.infer<typeof ModelOptionQuerySchema>;
