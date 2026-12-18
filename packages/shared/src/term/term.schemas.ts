import type { z } from 'zod';
import {
  TermSchemaBase,
  TermPublicSchemaBase,
  TermCreateSchemaBase,
  TermUpdateSchemaBase,
  TermQuerySchemaBase,
} from './term.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. TermSchemaBase.extend({...})).

export const TermSchema = TermSchemaBase;
export type Term = z.infer<typeof TermSchema>;

export const TermPublicSchema = TermPublicSchemaBase;
export type TermPublic = z.infer<typeof TermPublicSchema>;

export const TermCreateSchema = TermCreateSchemaBase;
export type TermCreate = z.infer<typeof TermCreateSchema>;

export const TermUpdateSchema = TermUpdateSchemaBase;
export type TermUpdate = z.infer<typeof TermUpdateSchema>;

export const TermQuerySchema = TermQuerySchemaBase;
export type TermQuery = z.infer<typeof TermQuerySchema>;
