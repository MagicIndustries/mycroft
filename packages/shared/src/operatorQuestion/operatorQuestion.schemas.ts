import type { z } from 'zod';
import {
  OperatorQuestionSchemaBase,
  OperatorQuestionPublicSchemaBase,
  OperatorQuestionCreateSchemaBase,
  OperatorQuestionUpdateSchemaBase,
  OperatorQuestionQuerySchemaBase,
} from './operatorQuestion.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. OperatorQuestionSchemaBase.extend({...})).

export const OperatorQuestionSchema = OperatorQuestionSchemaBase;
export type OperatorQuestion = z.infer<typeof OperatorQuestionSchema>;

export const OperatorQuestionPublicSchema = OperatorQuestionPublicSchemaBase;
export type OperatorQuestionPublic = z.infer<typeof OperatorQuestionPublicSchema>;

export const OperatorQuestionCreateSchema = OperatorQuestionCreateSchemaBase;
export type OperatorQuestionCreate = z.infer<typeof OperatorQuestionCreateSchema>;

export const OperatorQuestionUpdateSchema = OperatorQuestionUpdateSchemaBase;
export type OperatorQuestionUpdate = z.infer<typeof OperatorQuestionUpdateSchema>;

export const OperatorQuestionQuerySchema = OperatorQuestionQuerySchemaBase;
export type OperatorQuestionQuery = z.infer<typeof OperatorQuestionQuerySchema>;
