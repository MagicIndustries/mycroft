// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ProjectFolderSchema, ProjectFolderCreateSchema, ProjectFolderUpdateSchema, ProjectFolderQuerySchema,
} from './projectFolder.schemas.js';

const c = initContract();

export const projectFolderContractBase = c.router({
  list: {
    method: 'GET', path: '/projectFolders',
    query: ProjectFolderQuerySchema,
    responses: { 200: listResponse(ProjectFolderSchema) },
  },
  get: {
    method: 'GET', path: '/projectFolders/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ProjectFolderSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/projectFolders',
    body: ProjectFolderCreateSchema,
    responses: { 201: ProjectFolderSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/projectFolders/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ProjectFolderUpdateSchema,
    responses: { 200: ProjectFolderSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/projectFolders/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
