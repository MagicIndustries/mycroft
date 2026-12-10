import type { z } from 'zod';
import {
  BusMessageSchemaBase,
  BusMessagePublicSchemaBase,
  BusMessageCreateSchemaBase,
  BusMessageUpdateSchemaBase,
  BusMessageQuerySchemaBase,
} from './busMessage.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. BusMessageSchemaBase.extend({...})).

export const BusMessageSchema = BusMessageSchemaBase;
export type BusMessage = z.infer<typeof BusMessageSchema>;

export const BusMessagePublicSchema = BusMessagePublicSchemaBase;
export type BusMessagePublic = z.infer<typeof BusMessagePublicSchema>;

export const BusMessageCreateSchema = BusMessageCreateSchemaBase;
export type BusMessageCreate = z.infer<typeof BusMessageCreateSchema>;

export const BusMessageUpdateSchema = BusMessageUpdateSchemaBase;
export type BusMessageUpdate = z.infer<typeof BusMessageUpdateSchema>;

export const BusMessageQuerySchema = BusMessageQuerySchemaBase;
export type BusMessageQuery = z.infer<typeof BusMessageQuerySchema>;
