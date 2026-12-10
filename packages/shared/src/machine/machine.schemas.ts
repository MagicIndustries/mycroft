import type { z } from 'zod';
import {
  MachineSchemaBase,
  MachinePublicSchemaBase,
  MachineCreateSchemaBase,
  MachineUpdateSchemaBase,
  MachineQuerySchemaBase,
} from './machine.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. MachineSchemaBase.extend({...})).

export const MachineSchema = MachineSchemaBase;
export type Machine = z.infer<typeof MachineSchema>;

export const MachinePublicSchema = MachinePublicSchemaBase;
export type MachinePublic = z.infer<typeof MachinePublicSchema>;

export const MachineCreateSchema = MachineCreateSchemaBase;
export type MachineCreate = z.infer<typeof MachineCreateSchema>;

export const MachineUpdateSchema = MachineUpdateSchemaBase;
export type MachineUpdate = z.infer<typeof MachineUpdateSchema>;

export const MachineQuerySchema = MachineQuerySchemaBase;
export type MachineQuery = z.infer<typeof MachineQuerySchema>;
