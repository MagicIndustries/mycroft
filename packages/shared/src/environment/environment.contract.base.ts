// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  EnvironmentSchema, EnvironmentCreateSchema, EnvironmentUpdateSchema, EnvironmentQuerySchema,
} from './environment.schemas.js';

const c = initContract();

export const environmentContractBase = c.router({
  list: {
    method: 'GET', path: '/environments',
    query: EnvironmentQuerySchema,
    responses: { 200: listResponse(EnvironmentSchema) },
  },
  get: {
    method: 'GET', path: '/environments/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: EnvironmentSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/environments',
    body: EnvironmentCreateSchema,
    responses: { 201: EnvironmentSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/environments/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: EnvironmentUpdateSchema,
    responses: { 200: EnvironmentSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/environments/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
