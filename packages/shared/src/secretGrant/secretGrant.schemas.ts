import type { z } from 'zod';
import {
  SecretGrantSchemaBase,
  SecretGrantPublicSchemaBase,
  SecretGrantCreateSchemaBase,
  SecretGrantUpdateSchemaBase,
  SecretGrantQuerySchemaBase,
} from './secretGrant.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. SecretGrantSchemaBase.extend({...})).

export const SecretGrantSchema = SecretGrantSchemaBase;
export type SecretGrant = z.infer<typeof SecretGrantSchema>;

export const SecretGrantPublicSchema = SecretGrantPublicSchemaBase;
export type SecretGrantPublic = z.infer<typeof SecretGrantPublicSchema>;

export const SecretGrantCreateSchema = SecretGrantCreateSchemaBase;
export type SecretGrantCreate = z.infer<typeof SecretGrantCreateSchema>;

export const SecretGrantUpdateSchema = SecretGrantUpdateSchemaBase;
export type SecretGrantUpdate = z.infer<typeof SecretGrantUpdateSchema>;

export const SecretGrantQuerySchema = SecretGrantQuerySchemaBase;
export type SecretGrantQuery = z.infer<typeof SecretGrantQuerySchema>;
