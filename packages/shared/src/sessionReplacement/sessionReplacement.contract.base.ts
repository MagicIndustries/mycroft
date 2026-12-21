// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  SessionReplacementSchema, SessionReplacementCreateSchema, SessionReplacementUpdateSchema, SessionReplacementQuerySchema,
} from './sessionReplacement.schemas.js';

const c = initContract();

export const sessionReplacementContractBase = c.router({
  list: {
    method: 'GET', path: '/sessionReplacements',
    query: SessionReplacementQuerySchema,
    responses: { 200: listResponse(SessionReplacementSchema) },
  },
  get: {
    method: 'GET', path: '/sessionReplacements/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: SessionReplacementSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/sessionReplacements',
    body: SessionReplacementCreateSchema,
    responses: { 201: SessionReplacementSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/sessionReplacements/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: SessionReplacementUpdateSchema,
    responses: { 200: SessionReplacementSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/sessionReplacements/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
