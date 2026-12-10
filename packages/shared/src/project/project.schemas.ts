import type { z } from 'zod';
import {
  ProjectSchemaBase,
  ProjectPublicSchemaBase,
  ProjectCreateSchemaBase,
  ProjectUpdateSchemaBase,
  ProjectQuerySchemaBase,
} from './project.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ProjectSchemaBase.extend({...})).

export const ProjectSchema = ProjectSchemaBase;
export type Project = z.infer<typeof ProjectSchema>;

export const ProjectPublicSchema = ProjectPublicSchemaBase;
export type ProjectPublic = z.infer<typeof ProjectPublicSchema>;

export const ProjectCreateSchema = ProjectCreateSchemaBase;
export type ProjectCreate = z.infer<typeof ProjectCreateSchema>;

export const ProjectUpdateSchema = ProjectUpdateSchemaBase;
export type ProjectUpdate = z.infer<typeof ProjectUpdateSchema>;

export const ProjectQuerySchema = ProjectQuerySchemaBase;
export type ProjectQuery = z.infer<typeof ProjectQuerySchema>;
