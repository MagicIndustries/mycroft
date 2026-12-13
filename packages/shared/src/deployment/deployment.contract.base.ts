// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  DeploymentSchema, DeploymentCreateSchema, DeploymentUpdateSchema, DeploymentQuerySchema,
} from './deployment.schemas.js';

const c = initContract();

export const deploymentContractBase = c.router({
  list: {
    method: 'GET', path: '/deployments',
    query: DeploymentQuerySchema,
    responses: { 200: listResponse(DeploymentSchema) },
  },
  get: {
    method: 'GET', path: '/deployments/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: DeploymentSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/deployments',
    body: DeploymentCreateSchema,
    responses: { 201: DeploymentSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/deployments/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: DeploymentUpdateSchema,
    responses: { 200: DeploymentSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/deployments/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
