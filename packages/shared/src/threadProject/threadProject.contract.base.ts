// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ThreadProjectSchema, ThreadProjectCreateSchema, ThreadProjectUpdateSchema, ThreadProjectQuerySchema,
} from './threadProject.schemas.js';

const c = initContract();

export const threadProjectContractBase = c.router({
  list: {
    method: 'GET', path: '/threadProjects',
    query: ThreadProjectQuerySchema,
    responses: { 200: listResponse(ThreadProjectSchema) },
  },
  get: {
    method: 'GET', path: '/threadProjects/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ThreadProjectSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/threadProjects',
    body: ThreadProjectCreateSchema,
    responses: { 201: ThreadProjectSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/threadProjects/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ThreadProjectUpdateSchema,
    responses: { 200: ThreadProjectSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/threadProjects/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
