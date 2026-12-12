import type { z } from 'zod';
import {
  InstructionPartSchemaBase,
  InstructionPartPublicSchemaBase,
  InstructionPartCreateSchemaBase,
  InstructionPartUpdateSchemaBase,
  InstructionPartQuerySchemaBase,
} from './instructionPart.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. InstructionPartSchemaBase.extend({...})).

export const InstructionPartSchema = InstructionPartSchemaBase;
export type InstructionPart = z.infer<typeof InstructionPartSchema>;

export const InstructionPartPublicSchema = InstructionPartPublicSchemaBase;
export type InstructionPartPublic = z.infer<typeof InstructionPartPublicSchema>;

// The version number and the retired mark are kept by the server: a new part
// starts at 1, and saving a changed body makes the next version.
const kept = { version: true, retiredAt: true } as const;
export const InstructionPartCreateSchema = InstructionPartCreateSchemaBase.omit(kept);
export type InstructionPartCreate = z.infer<typeof InstructionPartCreateSchema>;

export const InstructionPartUpdateSchema = InstructionPartUpdateSchemaBase.omit(kept);
export type InstructionPartUpdate = z.infer<typeof InstructionPartUpdateSchema>;

export const InstructionPartQuerySchema = InstructionPartQuerySchemaBase;
export type InstructionPartQuery = z.infer<typeof InstructionPartQuerySchema>;
