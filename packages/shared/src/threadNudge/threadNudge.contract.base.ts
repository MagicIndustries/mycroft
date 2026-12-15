// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ThreadNudgeSchema, ThreadNudgeCreateSchema, ThreadNudgeUpdateSchema, ThreadNudgeQuerySchema,
} from './threadNudge.schemas.js';

const c = initContract();

export const threadNudgeContractBase = c.router({
  list: {
    method: 'GET', path: '/threadNudges',
    query: ThreadNudgeQuerySchema,
    responses: { 200: listResponse(ThreadNudgeSchema) },
  },
  get: {
    method: 'GET', path: '/threadNudges/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ThreadNudgeSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/threadNudges',
    body: ThreadNudgeCreateSchema,
    responses: { 201: ThreadNudgeSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/threadNudges/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ThreadNudgeUpdateSchema,
    responses: { 200: ThreadNudgeSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/threadNudges/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
