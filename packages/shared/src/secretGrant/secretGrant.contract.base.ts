// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  SecretGrantSchema, SecretGrantCreateSchema, SecretGrantUpdateSchema, SecretGrantQuerySchema,
} from './secretGrant.schemas.js';

const c = initContract();

export const secretGrantContractBase = c.router({
  list: {
    method: 'GET', path: '/secretGrants',
    query: SecretGrantQuerySchema,
    responses: { 200: listResponse(SecretGrantSchema) },
  },
  get: {
    method: 'GET', path: '/secretGrants/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: SecretGrantSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/secretGrants',
    body: SecretGrantCreateSchema,
    responses: { 201: SecretGrantSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/secretGrants/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: SecretGrantUpdateSchema,
    responses: { 200: SecretGrantSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/secretGrants/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
