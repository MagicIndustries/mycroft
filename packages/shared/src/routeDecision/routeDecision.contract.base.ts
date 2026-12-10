// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  RouteDecisionSchema, RouteDecisionQuerySchema,
} from './routeDecision.schemas.js';

const c = initContract();

export const routeDecisionContractBase = c.router({
  list: {
    method: 'GET', path: '/routeDecisions',
    query: RouteDecisionQuerySchema,
    responses: { 200: listResponse(RouteDecisionSchema) },
  },
  get: {
    method: 'GET', path: '/routeDecisions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: RouteDecisionSchema, 404: errorBody },
  },

});
