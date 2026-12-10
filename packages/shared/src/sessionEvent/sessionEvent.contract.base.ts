// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  SessionEventSchema, SessionEventQuerySchema,
} from './sessionEvent.schemas.js';

const c = initContract();

export const sessionEventContractBase = c.router({
  list: {
    method: 'GET', path: '/sessionEvents',
    query: SessionEventQuerySchema,
    responses: { 200: listResponse(SessionEventSchema) },
  },
  get: {
    method: 'GET', path: '/sessionEvents/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: SessionEventSchema, 404: errorBody },
  },

});
