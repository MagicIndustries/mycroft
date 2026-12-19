import type { z } from 'zod';
import {
  OwnCallSchemaBase,
  OwnCallPublicSchemaBase,
  OwnCallCreateSchemaBase,
  OwnCallUpdateSchemaBase,
  OwnCallQuerySchemaBase,
} from './ownCall.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. OwnCallSchemaBase.extend({...})).

export const OwnCallSchema = OwnCallSchemaBase;
export type OwnCall = z.infer<typeof OwnCallSchema>;

export const OwnCallPublicSchema = OwnCallPublicSchemaBase;
export type OwnCallPublic = z.infer<typeof OwnCallPublicSchema>;

export const OwnCallCreateSchema = OwnCallCreateSchemaBase;
export type OwnCallCreate = z.infer<typeof OwnCallCreateSchema>;

export const OwnCallUpdateSchema = OwnCallUpdateSchemaBase;
export type OwnCallUpdate = z.infer<typeof OwnCallUpdateSchema>;

export const OwnCallQuerySchema = OwnCallQuerySchemaBase;
export type OwnCallQuery = z.infer<typeof OwnCallQuerySchema>;
