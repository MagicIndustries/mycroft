// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  SessionReadSchema, SessionReadCreateSchema, SessionReadUpdateSchema, SessionReadQuerySchema,
} from './sessionRead.schemas.js';

const c = initContract();

export const sessionReadContractBase = c.router({
  list: {
    method: 'GET', path: '/sessionReads',
    query: SessionReadQuerySchema,
    responses: { 200: listResponse(SessionReadSchema) },
  },
  get: {
    method: 'GET', path: '/sessionReads/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: SessionReadSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/sessionReads',
    body: SessionReadCreateSchema,
    responses: { 201: SessionReadSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/sessionReads/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: SessionReadUpdateSchema,
    responses: { 200: SessionReadSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/sessionReads/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
