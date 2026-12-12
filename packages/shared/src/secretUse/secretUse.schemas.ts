import type { z } from 'zod';
import {
  SecretUseSchemaBase,
  SecretUsePublicSchemaBase,
  SecretUseCreateSchemaBase,
  SecretUseUpdateSchemaBase,
  SecretUseQuerySchemaBase,
} from './secretUse.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. SecretUseSchemaBase.extend({...})).

export const SecretUseSchema = SecretUseSchemaBase;
export type SecretUse = z.infer<typeof SecretUseSchema>;

export const SecretUsePublicSchema = SecretUsePublicSchemaBase;
export type SecretUsePublic = z.infer<typeof SecretUsePublicSchema>;

export const SecretUseCreateSchema = SecretUseCreateSchemaBase;
export type SecretUseCreate = z.infer<typeof SecretUseCreateSchema>;

export const SecretUseUpdateSchema = SecretUseUpdateSchemaBase;
export type SecretUseUpdate = z.infer<typeof SecretUseUpdateSchema>;

export const SecretUseQuerySchema = SecretUseQuerySchemaBase;
export type SecretUseQuery = z.infer<typeof SecretUseQuerySchema>;
