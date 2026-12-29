import type { z } from 'zod';
import {
  CoreTurnSchemaBase,
  CoreTurnPublicSchemaBase,
  CoreTurnCreateSchemaBase,
  CoreTurnUpdateSchemaBase,
  CoreTurnQuerySchemaBase,
} from './coreTurn.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. CoreTurnSchemaBase.extend({...})).

export const CoreTurnSchema = CoreTurnSchemaBase;
export type CoreTurn = z.infer<typeof CoreTurnSchema>;

export const CoreTurnPublicSchema = CoreTurnPublicSchemaBase;
export type CoreTurnPublic = z.infer<typeof CoreTurnPublicSchema>;

export const CoreTurnCreateSchema = CoreTurnCreateSchemaBase;
export type CoreTurnCreate = z.infer<typeof CoreTurnCreateSchema>;

export const CoreTurnUpdateSchema = CoreTurnUpdateSchemaBase;
export type CoreTurnUpdate = z.infer<typeof CoreTurnUpdateSchema>;

export const CoreTurnQuerySchema = CoreTurnQuerySchemaBase;
export type CoreTurnQuery = z.infer<typeof CoreTurnQuerySchema>;
