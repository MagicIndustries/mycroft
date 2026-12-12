import type { z } from 'zod';
import {
  ServiceSchemaBase,
  ServicePublicSchemaBase,
  ServiceCreateSchemaBase,
  ServiceUpdateSchemaBase,
  ServiceQuerySchemaBase,
} from './service.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ServiceSchemaBase.extend({...})).

export const ServiceSchema = ServiceSchemaBase;
export type Service = z.infer<typeof ServiceSchema>;

export const ServicePublicSchema = ServicePublicSchemaBase;
export type ServicePublic = z.infer<typeof ServicePublicSchema>;

export const ServiceCreateSchema = ServiceCreateSchemaBase;
export type ServiceCreate = z.infer<typeof ServiceCreateSchema>;

export const ServiceUpdateSchema = ServiceUpdateSchemaBase;
export type ServiceUpdate = z.infer<typeof ServiceUpdateSchema>;

export const ServiceQuerySchema = ServiceQuerySchemaBase;
export type ServiceQuery = z.infer<typeof ServiceQuerySchema>;
