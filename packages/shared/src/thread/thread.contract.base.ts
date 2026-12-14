// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ThreadSchema, ThreadCreateSchema, ThreadUpdateSchema, ThreadQuerySchema,
} from './thread.schemas.js';

const c = initContract();

export const threadContractBase = c.router({
  list: {
    method: 'GET', path: '/threads',
    query: ThreadQuerySchema,
    responses: { 200: listResponse(ThreadSchema) },
  },
  get: {
    method: 'GET', path: '/threads/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ThreadSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/threads',
    body: ThreadCreateSchema,
    responses: { 201: ThreadSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/threads/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ThreadUpdateSchema,
    responses: { 200: ThreadSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/threads/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
