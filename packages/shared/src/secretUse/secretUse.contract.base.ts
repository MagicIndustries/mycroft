// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  SecretUseSchema, SecretUseCreateSchema, SecretUseUpdateSchema, SecretUseQuerySchema,
} from './secretUse.schemas.js';

const c = initContract();

export const secretUseContractBase = c.router({
  list: {
    method: 'GET', path: '/secretUses',
    query: SecretUseQuerySchema,
    responses: { 200: listResponse(SecretUseSchema) },
  },
  get: {
    method: 'GET', path: '/secretUses/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: SecretUseSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/secretUses',
    body: SecretUseCreateSchema,
    responses: { 201: SecretUseSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/secretUses/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: SecretUseUpdateSchema,
    responses: { 200: SecretUseSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/secretUses/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
