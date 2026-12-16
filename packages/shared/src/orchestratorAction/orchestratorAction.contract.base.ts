// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  OrchestratorActionSchema, OrchestratorActionCreateSchema, OrchestratorActionUpdateSchema, OrchestratorActionQuerySchema,
} from './orchestratorAction.schemas.js';

const c = initContract();

export const orchestratorActionContractBase = c.router({
  list: {
    method: 'GET', path: '/orchestratorActions',
    query: OrchestratorActionQuerySchema,
    responses: { 200: listResponse(OrchestratorActionSchema) },
  },
  get: {
    method: 'GET', path: '/orchestratorActions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: OrchestratorActionSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/orchestratorActions',
    body: OrchestratorActionCreateSchema,
    responses: { 201: OrchestratorActionSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/orchestratorActions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: OrchestratorActionUpdateSchema,
    responses: { 200: OrchestratorActionSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/orchestratorActions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
