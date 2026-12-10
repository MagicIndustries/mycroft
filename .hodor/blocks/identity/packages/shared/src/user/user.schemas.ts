import { z } from 'zod';
import {
  UserSchemaBase,
  UserCreateSchemaBase,
  UserUpdateSchemaBase,
  UserAssignRoleSchemaBase,
  UserQuerySchemaBase,
} from './user.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. UserSchemaBase.extend({...})).

// Surface overlay (user.table.ts): names of surfaces this user may enter
// regardless of role. Optional on create (defaults to [] at the table),
// required on the entity and on a full update.
export const UserSchema = UserSchemaBase.extend({
  surfaces: z.array(z.string()),
});
export type User = z.infer<typeof UserSchema>;

export const UserCreateSchema = UserCreateSchemaBase.extend({
  surfaces: z.array(z.string()).optional(),
});
export type UserCreate = z.infer<typeof UserCreateSchema>;

export const UserUpdateSchema = UserUpdateSchemaBase.extend({
  surfaces: z.array(z.string()),
}).partial();
export type UserUpdate = z.infer<typeof UserUpdateSchema>;

export const UserAssignRoleSchema = UserAssignRoleSchemaBase;
export type UserAssignRole = z.infer<typeof UserAssignRoleSchema>;

export const UserQuerySchema = UserQuerySchemaBase;
export type UserQuery = z.infer<typeof UserQuerySchema>;
