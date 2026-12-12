import type { z } from 'zod';
import {
  ConnectionSchemaBase,
  ConnectionPublicSchemaBase,
  ConnectionCreateSchemaBase,
  ConnectionUpdateSchemaBase,
  ConnectionQuerySchemaBase,
} from './connection.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ConnectionSchemaBase.extend({...})).

export const ConnectionSchema = ConnectionSchemaBase;
export type Connection = z.infer<typeof ConnectionSchema>;

export const ConnectionPublicSchema = ConnectionPublicSchemaBase;
export type ConnectionPublic = z.infer<typeof ConnectionPublicSchema>;

export const ConnectionCreateSchema = ConnectionCreateSchemaBase;
export type ConnectionCreate = z.infer<typeof ConnectionCreateSchema>;

export const ConnectionUpdateSchema = ConnectionUpdateSchemaBase;
export type ConnectionUpdate = z.infer<typeof ConnectionUpdateSchema>;

export const ConnectionQuerySchema = ConnectionQuerySchemaBase;
export type ConnectionQuery = z.infer<typeof ConnectionQuerySchema>;
