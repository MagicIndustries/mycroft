import type { z } from 'zod';
import {
  SessionReplacementSchemaBase,
  SessionReplacementPublicSchemaBase,
  SessionReplacementCreateSchemaBase,
  SessionReplacementUpdateSchemaBase,
  SessionReplacementQuerySchemaBase,
} from './sessionReplacement.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. SessionReplacementSchemaBase.extend({...})).

export const SessionReplacementSchema = SessionReplacementSchemaBase;
export type SessionReplacement = z.infer<typeof SessionReplacementSchema>;

export const SessionReplacementPublicSchema = SessionReplacementPublicSchemaBase;
export type SessionReplacementPublic = z.infer<typeof SessionReplacementPublicSchema>;

export const SessionReplacementCreateSchema = SessionReplacementCreateSchemaBase;
export type SessionReplacementCreate = z.infer<typeof SessionReplacementCreateSchema>;

export const SessionReplacementUpdateSchema = SessionReplacementUpdateSchemaBase;
export type SessionReplacementUpdate = z.infer<typeof SessionReplacementUpdateSchema>;

export const SessionReplacementQuerySchema = SessionReplacementQuerySchemaBase;
export type SessionReplacementQuery = z.infer<typeof SessionReplacementQuerySchema>;
