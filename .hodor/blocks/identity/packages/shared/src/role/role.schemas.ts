// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own definition (e.g. .extend() the base schema).
import type { z } from 'zod';
import { RoleQuerySchemaBase } from './role.schemas.base.js';

export {
  RoleSchemaBase as RoleSchema,
  RoleWriteSchemaBase as RoleWriteSchema,
  CapabilityKeySchemaBase as CapabilityKeySchema,
  CapabilityGroupSchemaBase as CapabilityGroupSchema,
} from './role.schemas.base.js';

export const RoleQuerySchema = RoleQuerySchemaBase;
export type RoleQuery = z.infer<typeof RoleQuerySchema>;
