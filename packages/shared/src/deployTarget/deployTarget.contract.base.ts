// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  DeployTargetSchema, DeployTargetCreateSchema, DeployTargetUpdateSchema, DeployTargetQuerySchema,
} from './deployTarget.schemas.js';

const c = initContract();

export const deployTargetContractBase = c.router({
  list: {
    method: 'GET', path: '/deployTargets',
    query: DeployTargetQuerySchema,
    responses: { 200: listResponse(DeployTargetSchema) },
  },
  get: {
    method: 'GET', path: '/deployTargets/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: DeployTargetSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/deployTargets',
    body: DeployTargetCreateSchema,
    responses: { 201: DeployTargetSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/deployTargets/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: DeployTargetUpdateSchema,
    responses: { 200: DeployTargetSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/deployTargets/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
