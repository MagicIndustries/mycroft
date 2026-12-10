import type { z } from 'zod';
import {
  SessionEventSchemaBase,
  SessionEventPublicSchemaBase,
  SessionEventCreateSchemaBase,
  SessionEventUpdateSchemaBase,
  SessionEventQuerySchemaBase,
} from './sessionEvent.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. SessionEventSchemaBase.extend({...})).

export const SessionEventSchema = SessionEventSchemaBase;
export type SessionEvent = z.infer<typeof SessionEventSchema>;

export const SessionEventPublicSchema = SessionEventPublicSchemaBase;
export type SessionEventPublic = z.infer<typeof SessionEventPublicSchema>;

export const SessionEventCreateSchema = SessionEventCreateSchemaBase;
export type SessionEventCreate = z.infer<typeof SessionEventCreateSchema>;

export const SessionEventUpdateSchema = SessionEventUpdateSchemaBase;
export type SessionEventUpdate = z.infer<typeof SessionEventUpdateSchema>;

export const SessionEventQuerySchema = SessionEventQuerySchemaBase;
export type SessionEventQuery = z.infer<typeof SessionEventQuerySchema>;
