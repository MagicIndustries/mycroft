// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  RepoNeedSchema, RepoNeedCreateSchema, RepoNeedUpdateSchema, RepoNeedQuerySchema,
} from './repoNeed.schemas.js';

const c = initContract();

export const repoNeedContractBase = c.router({
  list: {
    method: 'GET', path: '/repoNeeds',
    query: RepoNeedQuerySchema,
    responses: { 200: listResponse(RepoNeedSchema) },
  },
  get: {
    method: 'GET', path: '/repoNeeds/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: RepoNeedSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/repoNeeds',
    body: RepoNeedCreateSchema,
    responses: { 201: RepoNeedSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/repoNeeds/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: RepoNeedUpdateSchema,
    responses: { 200: RepoNeedSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/repoNeeds/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
