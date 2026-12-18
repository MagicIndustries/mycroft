// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  RiskCheckSchema, RiskCheckCreateSchema, RiskCheckUpdateSchema, RiskCheckQuerySchema,
} from './riskCheck.schemas.js';

const c = initContract();

export const riskCheckContractBase = c.router({
  list: {
    method: 'GET', path: '/riskChecks',
    query: RiskCheckQuerySchema,
    responses: { 200: listResponse(RiskCheckSchema) },
  },
  get: {
    method: 'GET', path: '/riskChecks/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: RiskCheckSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/riskChecks',
    body: RiskCheckCreateSchema,
    responses: { 201: RiskCheckSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/riskChecks/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: RiskCheckUpdateSchema,
    responses: { 200: RiskCheckSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/riskChecks/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
