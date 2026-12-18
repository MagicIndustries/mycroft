// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  RiskRuleSchema, RiskRuleCreateSchema, RiskRuleUpdateSchema, RiskRuleQuerySchema,
} from './riskRule.schemas.js';

const c = initContract();

export const riskRuleContractBase = c.router({
  list: {
    method: 'GET', path: '/riskRules',
    query: RiskRuleQuerySchema,
    responses: { 200: listResponse(RiskRuleSchema) },
  },
  get: {
    method: 'GET', path: '/riskRules/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: RiskRuleSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/riskRules',
    body: RiskRuleCreateSchema,
    responses: { 201: RiskRuleSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/riskRules/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: RiskRuleUpdateSchema,
    responses: { 200: RiskRuleSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/riskRules/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
