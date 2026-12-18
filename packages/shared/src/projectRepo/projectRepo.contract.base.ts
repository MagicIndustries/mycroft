// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ProjectRepoSchema, ProjectRepoCreateSchema, ProjectRepoUpdateSchema, ProjectRepoQuerySchema,
} from './projectRepo.schemas.js';

const c = initContract();

export const projectRepoContractBase = c.router({
  list: {
    method: 'GET', path: '/projectRepos',
    query: ProjectRepoQuerySchema,
    responses: { 200: listResponse(ProjectRepoSchema) },
  },
  get: {
    method: 'GET', path: '/projectRepos/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ProjectRepoSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/projectRepos',
    body: ProjectRepoCreateSchema,
    responses: { 201: ProjectRepoSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/projectRepos/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ProjectRepoUpdateSchema,
    responses: { 200: ProjectRepoSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/projectRepos/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
