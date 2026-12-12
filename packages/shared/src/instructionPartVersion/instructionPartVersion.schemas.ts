import type { z } from 'zod';
import {
  InstructionPartVersionSchemaBase,
  InstructionPartVersionPublicSchemaBase,
  InstructionPartVersionCreateSchemaBase,
  InstructionPartVersionUpdateSchemaBase,
  InstructionPartVersionQuerySchemaBase,
} from './instructionPartVersion.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. InstructionPartVersionSchemaBase.extend({...})).

export const InstructionPartVersionSchema = InstructionPartVersionSchemaBase;
export type InstructionPartVersion = z.infer<typeof InstructionPartVersionSchema>;

export const InstructionPartVersionPublicSchema = InstructionPartVersionPublicSchemaBase;
export type InstructionPartVersionPublic = z.infer<typeof InstructionPartVersionPublicSchema>;

export const InstructionPartVersionCreateSchema = InstructionPartVersionCreateSchemaBase;
export type InstructionPartVersionCreate = z.infer<typeof InstructionPartVersionCreateSchema>;

export const InstructionPartVersionUpdateSchema = InstructionPartVersionUpdateSchemaBase;
export type InstructionPartVersionUpdate = z.infer<typeof InstructionPartVersionUpdateSchema>;

export const InstructionPartVersionQuerySchema = InstructionPartVersionQuerySchemaBase;
export type InstructionPartVersionQuery = z.infer<typeof InstructionPartVersionQuerySchema>;
