// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ProjectAreaSchema, ProjectAreaCreateSchema, ProjectAreaUpdateSchema, ProjectAreaQuerySchema,
} from './projectArea.schemas.js';

const c = initContract();

export const projectAreaContractBase = c.router({
  list: {
    method: 'GET', path: '/projectAreas',
    query: ProjectAreaQuerySchema,
    responses: { 200: listResponse(ProjectAreaSchema) },
  },
  get: {
    method: 'GET', path: '/projectAreas/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ProjectAreaSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/projectAreas',
    body: ProjectAreaCreateSchema,
    responses: { 201: ProjectAreaSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/projectAreas/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ProjectAreaUpdateSchema,
    responses: { 200: ProjectAreaSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/projectAreas/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
