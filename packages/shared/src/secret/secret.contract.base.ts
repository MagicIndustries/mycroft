// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  SecretSchema, SecretCreateSchema, SecretUpdateSchema, SecretQuerySchema,
} from './secret.schemas.js';

const c = initContract();

export const secretContractBase = c.router({
  list: {
    method: 'GET', path: '/secrets',
    query: SecretQuerySchema,
    responses: { 200: listResponse(SecretSchema) },
  },
  get: {
    method: 'GET', path: '/secrets/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: SecretSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/secrets',
    body: SecretCreateSchema,
    responses: { 201: SecretSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/secrets/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: SecretUpdateSchema,
    responses: { 200: SecretSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/secrets/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
