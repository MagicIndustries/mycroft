// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  RepoSchema, RepoCreateSchema, RepoUpdateSchema, RepoQuerySchema,
} from './repo.schemas.js';

const c = initContract();

export const repoContractBase = c.router({
  list: {
    method: 'GET', path: '/repos',
    query: RepoQuerySchema,
    responses: { 200: listResponse(RepoSchema) },
  },
  get: {
    method: 'GET', path: '/repos/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: RepoSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/repos',
    body: RepoCreateSchema,
    responses: { 201: RepoSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/repos/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: RepoUpdateSchema,
    responses: { 200: RepoSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/repos/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
