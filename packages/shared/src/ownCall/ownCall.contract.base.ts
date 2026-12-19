// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  OwnCallSchema, OwnCallQuerySchema,
} from './ownCall.schemas.js';

const c = initContract();

export const ownCallContractBase = c.router({
  list: {
    method: 'GET', path: '/ownCalls',
    query: OwnCallQuerySchema,
    responses: { 200: listResponse(OwnCallSchema) },
  },
  get: {
    method: 'GET', path: '/ownCalls/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: OwnCallSchema, 404: errorBody },
  },

});
