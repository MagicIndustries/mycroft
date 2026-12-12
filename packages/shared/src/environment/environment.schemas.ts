import type { z } from 'zod';
import {
  EnvironmentSchemaBase,
  EnvironmentPublicSchemaBase,
  EnvironmentCreateSchemaBase,
  EnvironmentUpdateSchemaBase,
  EnvironmentQuerySchemaBase,
} from './environment.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. EnvironmentSchemaBase.extend({...})).

export const EnvironmentSchema = EnvironmentSchemaBase;
export type Environment = z.infer<typeof EnvironmentSchema>;

export const EnvironmentPublicSchema = EnvironmentPublicSchemaBase;
export type EnvironmentPublic = z.infer<typeof EnvironmentPublicSchema>;

export const EnvironmentCreateSchema = EnvironmentCreateSchemaBase;
export type EnvironmentCreate = z.infer<typeof EnvironmentCreateSchema>;

export const EnvironmentUpdateSchema = EnvironmentUpdateSchemaBase;
export type EnvironmentUpdate = z.infer<typeof EnvironmentUpdateSchema>;

export const EnvironmentQuerySchema = EnvironmentQuerySchemaBase;
export type EnvironmentQuery = z.infer<typeof EnvironmentQuerySchema>;
