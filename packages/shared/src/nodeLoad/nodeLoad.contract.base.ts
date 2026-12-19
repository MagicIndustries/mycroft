// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  NodeLoadSchema, NodeLoadQuerySchema,
} from './nodeLoad.schemas.js';

const c = initContract();

export const nodeLoadContractBase = c.router({
  list: {
    method: 'GET', path: '/nodeLoads',
    query: NodeLoadQuerySchema,
    responses: { 200: listResponse(NodeLoadSchema) },
  },
  get: {
    method: 'GET', path: '/nodeLoads/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: NodeLoadSchema, 404: errorBody },
  },

});
