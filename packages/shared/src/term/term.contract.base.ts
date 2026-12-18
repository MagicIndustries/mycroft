// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  TermSchema, TermCreateSchema, TermUpdateSchema, TermQuerySchema,
} from './term.schemas.js';

const c = initContract();

export const termContractBase = c.router({
  list: {
    method: 'GET', path: '/terms',
    query: TermQuerySchema,
    responses: { 200: listResponse(TermSchema) },
  },
  get: {
    method: 'GET', path: '/terms/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: TermSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/terms',
    body: TermCreateSchema,
    responses: { 201: TermSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/terms/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: TermUpdateSchema,
    responses: { 200: TermSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/terms/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
