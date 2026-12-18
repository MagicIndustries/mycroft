import { z } from 'zod';
import {
  MachineSchemaBase,
  MachinePublicSchemaBase,
  MachineCreateSchemaBase,
  MachineUpdateSchemaBase,
  MachineQuerySchemaBase,
} from './machine.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. MachineSchemaBase.extend({...})).

/** The tools found on a machine, by tool name: a version, true when present without one, null when absent. */
const ToolsFound = z
  .record(z.string(), z.union([z.string(), z.literal(true), z.null()]))
  .nullable();

export const MachineSchema = MachineSchemaBase.extend({ tools: ToolsFound });
export type Machine = z.infer<typeof MachineSchema>;

export const MachinePublicSchema = MachinePublicSchemaBase;
export type MachinePublic = z.infer<typeof MachinePublicSchema>;

export const MachineCreateSchema = MachineCreateSchemaBase.extend({ tools: ToolsFound });
export type MachineCreate = z.infer<typeof MachineCreateSchema>;

export const MachineUpdateSchema = MachineUpdateSchemaBase.extend({ tools: ToolsFound.optional() });
export type MachineUpdate = z.infer<typeof MachineUpdateSchema>;

export const MachineQuerySchema = MachineQuerySchemaBase;
export type MachineQuery = z.infer<typeof MachineQuerySchema>;
