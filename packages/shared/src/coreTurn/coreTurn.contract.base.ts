// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  CoreTurnSchema, CoreTurnCreateSchema, CoreTurnUpdateSchema, CoreTurnQuerySchema,
} from './coreTurn.schemas.js';

const c = initContract();

export const coreTurnContractBase = c.router({
  list: {
    method: 'GET', path: '/coreTurns',
    query: CoreTurnQuerySchema,
    responses: { 200: listResponse(CoreTurnSchema) },
  },
  get: {
    method: 'GET', path: '/coreTurns/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: CoreTurnSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/coreTurns',
    body: CoreTurnCreateSchema,
    responses: { 201: CoreTurnSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/coreTurns/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: CoreTurnUpdateSchema,
    responses: { 200: CoreTurnSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/coreTurns/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
