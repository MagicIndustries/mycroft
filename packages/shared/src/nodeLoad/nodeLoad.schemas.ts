import type { z } from 'zod';
import {
  NodeLoadSchemaBase,
  NodeLoadPublicSchemaBase,
  NodeLoadCreateSchemaBase,
  NodeLoadUpdateSchemaBase,
  NodeLoadQuerySchemaBase,
} from './nodeLoad.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. NodeLoadSchemaBase.extend({...})).

export const NodeLoadSchema = NodeLoadSchemaBase;
export type NodeLoad = z.infer<typeof NodeLoadSchema>;

export const NodeLoadPublicSchema = NodeLoadPublicSchemaBase;
export type NodeLoadPublic = z.infer<typeof NodeLoadPublicSchema>;

export const NodeLoadCreateSchema = NodeLoadCreateSchemaBase;
export type NodeLoadCreate = z.infer<typeof NodeLoadCreateSchema>;

export const NodeLoadUpdateSchema = NodeLoadUpdateSchemaBase;
export type NodeLoadUpdate = z.infer<typeof NodeLoadUpdateSchema>;

export const NodeLoadQuerySchema = NodeLoadQuerySchemaBase;
export type NodeLoadQuery = z.infer<typeof NodeLoadQuerySchema>;
