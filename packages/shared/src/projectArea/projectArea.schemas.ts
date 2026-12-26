import type { z } from 'zod';
import {
  ProjectAreaSchemaBase,
  ProjectAreaPublicSchemaBase,
  ProjectAreaCreateSchemaBase,
  ProjectAreaUpdateSchemaBase,
  ProjectAreaQuerySchemaBase,
} from './projectArea.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ProjectAreaSchemaBase.extend({...})).

export const ProjectAreaSchema = ProjectAreaSchemaBase;
export type ProjectArea = z.infer<typeof ProjectAreaSchema>;

export const ProjectAreaPublicSchema = ProjectAreaPublicSchemaBase;
export type ProjectAreaPublic = z.infer<typeof ProjectAreaPublicSchema>;

export const ProjectAreaCreateSchema = ProjectAreaCreateSchemaBase;
export type ProjectAreaCreate = z.infer<typeof ProjectAreaCreateSchema>;

export const ProjectAreaUpdateSchema = ProjectAreaUpdateSchemaBase;
export type ProjectAreaUpdate = z.infer<typeof ProjectAreaUpdateSchema>;

export const ProjectAreaQuerySchema = ProjectAreaQuerySchemaBase;
export type ProjectAreaQuery = z.infer<typeof ProjectAreaQuerySchema>;
