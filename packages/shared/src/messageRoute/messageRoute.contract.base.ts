// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  MessageRouteSchema, MessageRouteCreateSchema, MessageRouteUpdateSchema, MessageRouteQuerySchema,
} from './messageRoute.schemas.js';

const c = initContract();

export const messageRouteContractBase = c.router({
  list: {
    method: 'GET', path: '/messageRoutes',
    query: MessageRouteQuerySchema,
    responses: { 200: listResponse(MessageRouteSchema) },
  },
  get: {
    method: 'GET', path: '/messageRoutes/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: MessageRouteSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/messageRoutes',
    body: MessageRouteCreateSchema,
    responses: { 201: MessageRouteSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/messageRoutes/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: MessageRouteUpdateSchema,
    responses: { 200: MessageRouteSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/messageRoutes/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
