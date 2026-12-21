import type { z } from 'zod';
import {
  NoticeSchemaBase,
  NoticePublicSchemaBase,
  NoticeCreateSchemaBase,
  NoticeUpdateSchemaBase,
  NoticeQuerySchemaBase,
} from './notice.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. NoticeSchemaBase.extend({...})).

export const NoticeSchema = NoticeSchemaBase;
export type Notice = z.infer<typeof NoticeSchema>;

export const NoticePublicSchema = NoticePublicSchemaBase;
export type NoticePublic = z.infer<typeof NoticePublicSchema>;

export const NoticeCreateSchema = NoticeCreateSchemaBase;
export type NoticeCreate = z.infer<typeof NoticeCreateSchema>;

export const NoticeUpdateSchema = NoticeUpdateSchemaBase;
export type NoticeUpdate = z.infer<typeof NoticeUpdateSchema>;

export const NoticeQuerySchema = NoticeQuerySchemaBase;
export type NoticeQuery = z.infer<typeof NoticeQuerySchema>;
