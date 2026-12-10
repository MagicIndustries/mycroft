import type { z } from 'zod';
import {
  SessionReadSchemaBase,
  SessionReadPublicSchemaBase,
  SessionReadCreateSchemaBase,
  SessionReadUpdateSchemaBase,
  SessionReadQuerySchemaBase,
} from './sessionRead.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. SessionReadSchemaBase.extend({...})).

export const SessionReadSchema = SessionReadSchemaBase;
export type SessionRead = z.infer<typeof SessionReadSchema>;

export const SessionReadPublicSchema = SessionReadPublicSchemaBase;
export type SessionReadPublic = z.infer<typeof SessionReadPublicSchema>;

export const SessionReadCreateSchema = SessionReadCreateSchemaBase;
export type SessionReadCreate = z.infer<typeof SessionReadCreateSchema>;

export const SessionReadUpdateSchema = SessionReadUpdateSchemaBase;
export type SessionReadUpdate = z.infer<typeof SessionReadUpdateSchema>;

export const SessionReadQuerySchema = SessionReadQuerySchemaBase;
export type SessionReadQuery = z.infer<typeof SessionReadQuerySchema>;
