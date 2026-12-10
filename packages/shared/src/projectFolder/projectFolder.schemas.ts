import type { z } from 'zod';
import {
  ProjectFolderSchemaBase,
  ProjectFolderPublicSchemaBase,
  ProjectFolderCreateSchemaBase,
  ProjectFolderUpdateSchemaBase,
  ProjectFolderQuerySchemaBase,
} from './projectFolder.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ProjectFolderSchemaBase.extend({...})).

export const ProjectFolderSchema = ProjectFolderSchemaBase;
export type ProjectFolder = z.infer<typeof ProjectFolderSchema>;

export const ProjectFolderPublicSchema = ProjectFolderPublicSchemaBase;
export type ProjectFolderPublic = z.infer<typeof ProjectFolderPublicSchema>;

export const ProjectFolderCreateSchema = ProjectFolderCreateSchemaBase;
export type ProjectFolderCreate = z.infer<typeof ProjectFolderCreateSchema>;

export const ProjectFolderUpdateSchema = ProjectFolderUpdateSchemaBase;
export type ProjectFolderUpdate = z.infer<typeof ProjectFolderUpdateSchema>;

export const ProjectFolderQuerySchema = ProjectFolderQuerySchemaBase;
export type ProjectFolderQuery = z.infer<typeof ProjectFolderQuerySchema>;
