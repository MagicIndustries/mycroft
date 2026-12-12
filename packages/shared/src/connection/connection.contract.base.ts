// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ConnectionSchema, ConnectionCreateSchema, ConnectionUpdateSchema, ConnectionQuerySchema,
} from './connection.schemas.js';

const c = initContract();

export const connectionContractBase = c.router({
  list: {
    method: 'GET', path: '/connections',
    query: ConnectionQuerySchema,
    responses: { 200: listResponse(ConnectionSchema) },
  },
  get: {
    method: 'GET', path: '/connections/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ConnectionSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/connections',
    body: ConnectionCreateSchema,
    responses: { 201: ConnectionSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/connections/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ConnectionUpdateSchema,
    responses: { 200: ConnectionSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/connections/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
