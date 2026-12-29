// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  PlanStepSchema, PlanStepCreateSchema, PlanStepUpdateSchema, PlanStepQuerySchema,
} from './planStep.schemas.js';

const c = initContract();

export const planStepContractBase = c.router({
  list: {
    method: 'GET', path: '/planSteps',
    query: PlanStepQuerySchema,
    responses: { 200: listResponse(PlanStepSchema) },
  },
  get: {
    method: 'GET', path: '/planSteps/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: PlanStepSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/planSteps',
    body: PlanStepCreateSchema,
    responses: { 201: PlanStepSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/planSteps/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: PlanStepUpdateSchema,
    responses: { 200: PlanStepSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/planSteps/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
