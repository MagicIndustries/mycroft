// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ThreadEntrySchema, ThreadEntryCreateSchema, ThreadEntryUpdateSchema, ThreadEntryQuerySchema,
} from './threadEntry.schemas.js';

const c = initContract();

export const threadEntryContractBase = c.router({
  list: {
    method: 'GET', path: '/threadEntries',
    query: ThreadEntryQuerySchema,
    responses: { 200: listResponse(ThreadEntrySchema) },
  },
  get: {
    method: 'GET', path: '/threadEntries/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ThreadEntrySchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/threadEntries',
    body: ThreadEntryCreateSchema,
    responses: { 201: ThreadEntrySchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/threadEntries/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ThreadEntryUpdateSchema,
    responses: { 200: ThreadEntrySchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/threadEntries/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
