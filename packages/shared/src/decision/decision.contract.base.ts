// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  DecisionSchema, DecisionCreateSchema, DecisionUpdateSchema, DecisionQuerySchema,
} from './decision.schemas.js';

const c = initContract();

export const decisionContractBase = c.router({
  list: {
    method: 'GET', path: '/decisions',
    query: DecisionQuerySchema,
    responses: { 200: listResponse(DecisionSchema) },
  },
  get: {
    method: 'GET', path: '/decisions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: DecisionSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/decisions',
    body: DecisionCreateSchema,
    responses: { 201: DecisionSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/decisions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: DecisionUpdateSchema,
    responses: { 200: DecisionSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/decisions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
