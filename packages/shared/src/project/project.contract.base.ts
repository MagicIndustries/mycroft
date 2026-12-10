// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ProjectSchema, ProjectCreateSchema, ProjectUpdateSchema, ProjectQuerySchema,
} from './project.schemas.js';

const c = initContract();

export const projectContractBase = c.router({
  list: {
    method: 'GET', path: '/projects',
    query: ProjectQuerySchema,
    responses: { 200: listResponse(ProjectSchema) },
  },
  get: {
    method: 'GET', path: '/projects/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ProjectSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/projects',
    body: ProjectCreateSchema,
    responses: { 201: ProjectSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/projects/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ProjectUpdateSchema,
    responses: { 200: ProjectSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/projects/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
