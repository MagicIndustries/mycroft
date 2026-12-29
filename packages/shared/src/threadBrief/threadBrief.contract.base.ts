// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ThreadBriefSchema, ThreadBriefCreateSchema, ThreadBriefUpdateSchema, ThreadBriefQuerySchema,
} from './threadBrief.schemas.js';

const c = initContract();

export const threadBriefContractBase = c.router({
  list: {
    method: 'GET', path: '/threadBriefs',
    query: ThreadBriefQuerySchema,
    responses: { 200: listResponse(ThreadBriefSchema) },
  },
  get: {
    method: 'GET', path: '/threadBriefs/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ThreadBriefSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/threadBriefs',
    body: ThreadBriefCreateSchema,
    responses: { 201: ThreadBriefSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/threadBriefs/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ThreadBriefUpdateSchema,
    responses: { 200: ThreadBriefSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/threadBriefs/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
