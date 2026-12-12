// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  OrganisationSchema, OrganisationCreateSchema, OrganisationUpdateSchema, OrganisationQuerySchema,
} from './organisation.schemas.js';

const c = initContract();

export const organisationContractBase = c.router({
  list: {
    method: 'GET', path: '/organisations',
    query: OrganisationQuerySchema,
    responses: { 200: listResponse(OrganisationSchema) },
  },
  get: {
    method: 'GET', path: '/organisations/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: OrganisationSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/organisations',
    body: OrganisationCreateSchema,
    responses: { 201: OrganisationSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/organisations/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: OrganisationUpdateSchema,
    responses: { 200: OrganisationSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/organisations/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
