import type { z } from 'zod';
import {
  MessageRouteSchemaBase,
  MessageRoutePublicSchemaBase,
  MessageRouteCreateSchemaBase,
  MessageRouteUpdateSchemaBase,
  MessageRouteQuerySchemaBase,
} from './messageRoute.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. MessageRouteSchemaBase.extend({...})).

export const MessageRouteSchema = MessageRouteSchemaBase;
export type MessageRoute = z.infer<typeof MessageRouteSchema>;

export const MessageRoutePublicSchema = MessageRoutePublicSchemaBase;
export type MessageRoutePublic = z.infer<typeof MessageRoutePublicSchema>;

export const MessageRouteCreateSchema = MessageRouteCreateSchemaBase;
export type MessageRouteCreate = z.infer<typeof MessageRouteCreateSchema>;

export const MessageRouteUpdateSchema = MessageRouteUpdateSchemaBase;
export type MessageRouteUpdate = z.infer<typeof MessageRouteUpdateSchema>;

export const MessageRouteQuerySchema = MessageRouteQuerySchemaBase;
export type MessageRouteQuery = z.infer<typeof MessageRouteQuerySchema>;
