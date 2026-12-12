import type { z } from 'zod';
import {
  SessionInstructionSchemaBase,
  SessionInstructionPublicSchemaBase,
  SessionInstructionCreateSchemaBase,
  SessionInstructionUpdateSchemaBase,
  SessionInstructionQuerySchemaBase,
} from './sessionInstruction.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. SessionInstructionSchemaBase.extend({...})).

export const SessionInstructionSchema = SessionInstructionSchemaBase;
export type SessionInstruction = z.infer<typeof SessionInstructionSchema>;

export const SessionInstructionPublicSchema = SessionInstructionPublicSchemaBase;
export type SessionInstructionPublic = z.infer<typeof SessionInstructionPublicSchema>;

export const SessionInstructionCreateSchema = SessionInstructionCreateSchemaBase;
export type SessionInstructionCreate = z.infer<typeof SessionInstructionCreateSchema>;

export const SessionInstructionUpdateSchema = SessionInstructionUpdateSchemaBase;
export type SessionInstructionUpdate = z.infer<typeof SessionInstructionUpdateSchema>;

export const SessionInstructionQuerySchema = SessionInstructionQuerySchemaBase;
export type SessionInstructionQuery = z.infer<typeof SessionInstructionQuerySchema>;
