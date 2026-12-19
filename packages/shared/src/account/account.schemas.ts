import type { z } from 'zod';
import {
  AccountSchemaBase,
  AccountPublicSchemaBase,
  AccountCreateSchemaBase,
  AccountUpdateSchemaBase,
  AccountQuerySchemaBase,
} from './account.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. AccountSchemaBase.extend({...})).

export const AccountSchema = AccountSchemaBase;
export type Account = z.infer<typeof AccountSchema>;

export const AccountPublicSchema = AccountPublicSchemaBase;
export type AccountPublic = z.infer<typeof AccountPublicSchema>;

export const AccountCreateSchema = AccountCreateSchemaBase;
export type AccountCreate = z.infer<typeof AccountCreateSchema>;

export const AccountUpdateSchema = AccountUpdateSchemaBase;
export type AccountUpdate = z.infer<typeof AccountUpdateSchema>;

export const AccountQuerySchema = AccountQuerySchemaBase;
export type AccountQuery = z.infer<typeof AccountQuerySchema>;
