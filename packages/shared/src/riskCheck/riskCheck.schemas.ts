import type { z } from 'zod';
import {
  RiskCheckSchemaBase,
  RiskCheckPublicSchemaBase,
  RiskCheckCreateSchemaBase,
  RiskCheckUpdateSchemaBase,
  RiskCheckQuerySchemaBase,
} from './riskCheck.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. RiskCheckSchemaBase.extend({...})).

export const RiskCheckSchema = RiskCheckSchemaBase;
export type RiskCheck = z.infer<typeof RiskCheckSchema>;

export const RiskCheckPublicSchema = RiskCheckPublicSchemaBase;
export type RiskCheckPublic = z.infer<typeof RiskCheckPublicSchema>;

export const RiskCheckCreateSchema = RiskCheckCreateSchemaBase;
export type RiskCheckCreate = z.infer<typeof RiskCheckCreateSchema>;

export const RiskCheckUpdateSchema = RiskCheckUpdateSchemaBase;
export type RiskCheckUpdate = z.infer<typeof RiskCheckUpdateSchema>;

export const RiskCheckQuerySchema = RiskCheckQuerySchemaBase;
export type RiskCheckQuery = z.infer<typeof RiskCheckQuerySchema>;
