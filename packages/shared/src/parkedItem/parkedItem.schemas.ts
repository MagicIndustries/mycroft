import type { z } from 'zod';
import {
  ParkedItemSchemaBase,
  ParkedItemPublicSchemaBase,
  ParkedItemCreateSchemaBase,
  ParkedItemUpdateSchemaBase,
  ParkedItemQuerySchemaBase,
} from './parkedItem.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ParkedItemSchemaBase.extend({...})).

export const ParkedItemSchema = ParkedItemSchemaBase;
export type ParkedItem = z.infer<typeof ParkedItemSchema>;

export const ParkedItemPublicSchema = ParkedItemPublicSchemaBase;
export type ParkedItemPublic = z.infer<typeof ParkedItemPublicSchema>;

export const ParkedItemCreateSchema = ParkedItemCreateSchemaBase;
export type ParkedItemCreate = z.infer<typeof ParkedItemCreateSchema>;

export const ParkedItemUpdateSchema = ParkedItemUpdateSchemaBase;
export type ParkedItemUpdate = z.infer<typeof ParkedItemUpdateSchema>;

export const ParkedItemQuerySchema = ParkedItemQuerySchemaBase;
export type ParkedItemQuery = z.infer<typeof ParkedItemQuerySchema>;
