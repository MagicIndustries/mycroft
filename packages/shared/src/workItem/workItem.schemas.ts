import type { z } from 'zod';
import {
  WorkItemSchemaBase,
  WorkItemPublicSchemaBase,
  WorkItemCreateSchemaBase,
  WorkItemUpdateSchemaBase,
  WorkItemQuerySchemaBase,
} from './workItem.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. WorkItemSchemaBase.extend({...})).

export const WorkItemSchema = WorkItemSchemaBase;
export type WorkItem = z.infer<typeof WorkItemSchema>;

export const WorkItemPublicSchema = WorkItemPublicSchemaBase;
export type WorkItemPublic = z.infer<typeof WorkItemPublicSchema>;

export const WorkItemCreateSchema = WorkItemCreateSchemaBase;
export type WorkItemCreate = z.infer<typeof WorkItemCreateSchema>;

export const WorkItemUpdateSchema = WorkItemUpdateSchemaBase;
export type WorkItemUpdate = z.infer<typeof WorkItemUpdateSchema>;

export const WorkItemQuerySchema = WorkItemQuerySchemaBase;
export type WorkItemQuery = z.infer<typeof WorkItemQuerySchema>;
