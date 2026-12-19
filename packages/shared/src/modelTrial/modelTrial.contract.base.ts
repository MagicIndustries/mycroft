// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ModelTrialSchema, ModelTrialCreateSchema, ModelTrialUpdateSchema, ModelTrialQuerySchema,
} from './modelTrial.schemas.js';

const c = initContract();

export const modelTrialContractBase = c.router({
  list: {
    method: 'GET', path: '/modelTrials',
    query: ModelTrialQuerySchema,
    responses: { 200: listResponse(ModelTrialSchema) },
  },
  get: {
    method: 'GET', path: '/modelTrials/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ModelTrialSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/modelTrials',
    body: ModelTrialCreateSchema,
    responses: { 201: ModelTrialSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/modelTrials/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ModelTrialUpdateSchema,
    responses: { 200: ModelTrialSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/modelTrials/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
