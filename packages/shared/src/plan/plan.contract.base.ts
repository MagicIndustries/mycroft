// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  PlanSchema, PlanCreateSchema, PlanUpdateSchema, PlanQuerySchema,
} from './plan.schemas.js';

const c = initContract();

export const planContractBase = c.router({
  list: {
    method: 'GET', path: '/plans',
    query: PlanQuerySchema,
    responses: { 200: listResponse(PlanSchema) },
  },
  get: {
    method: 'GET', path: '/plans/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: PlanSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/plans',
    body: PlanCreateSchema,
    responses: { 201: PlanSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/plans/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: PlanUpdateSchema,
    responses: { 200: PlanSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/plans/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
