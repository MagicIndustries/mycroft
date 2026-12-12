// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  RepoRefSchema, RepoRefCreateSchema, RepoRefUpdateSchema, RepoRefQuerySchema,
} from './repoRef.schemas.js';

const c = initContract();

export const repoRefContractBase = c.router({
  list: {
    method: 'GET', path: '/repoRefs',
    query: RepoRefQuerySchema,
    responses: { 200: listResponse(RepoRefSchema) },
  },
  get: {
    method: 'GET', path: '/repoRefs/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: RepoRefSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/repoRefs',
    body: RepoRefCreateSchema,
    responses: { 201: RepoRefSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/repoRefs/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: RepoRefUpdateSchema,
    responses: { 200: RepoRefSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/repoRefs/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
