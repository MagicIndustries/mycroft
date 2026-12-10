// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  UserSchema,
  UserCreateSchema,
  UserUpdateSchema,
  UserAssignRoleSchema,
  UserQuerySchema,
} from './user.schemas.js';

const c = initContract();

export const userContractBase = c.router({
  list: {
    method: 'GET',
    path: '/users',
    query: UserQuerySchema,
    responses: { 200: listResponse(UserSchema) },
  },
  get: {
    method: 'GET',
    path: '/users/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: UserSchema, 404: errorBody },
  },
  create: {
    method: 'POST',
    path: '/users',
    body: UserCreateSchema,
    responses: { 201: UserSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH',
    path: '/users/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: UserUpdateSchema,
    responses: { 200: UserSchema, 404: errorBody, 422: errorBody },
  },
  card: {
    // Just enough to show a person where a record names one — created-by,
    // updated-by, an owner — for ANY signed-in user, not only user:read
    // holders: a screen that may show a record may show who touched it.
    // Identity has no name column, so the email is the label (as provenance's
    // asserter names already use it). Not UserSchema: lock state, surfaces
    // and audit columns are user:read's business.
    method: 'GET',
    path: '/users/:id/card',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: {
      200: z.object({ id: z.number().int(), email: z.email() }),
      404: errorBody,
    },
  },
  roles: {
    // The roles a user holds RIGHT NOW. Its own route rather than a field on
    // the user, because the list would then need one query per row to fill
    // it — and the only screen that wants it is editing a single person.
    method: 'GET',
    path: '/users/:id/roles',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: {
      200: z.array(z.object({ id: z.number().int(), name: z.string() })),
      403: errorBody,
      404: errorBody,
    },
  },
  assignRole: {
    // Role assignment is its own capability (user:assign-role), separate
    // from update — an admin can hand out roles up to their own level.
    method: 'PUT',
    path: '/users/:id/role',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: UserAssignRoleSchema,
    responses: { 200: UserSchema, 403: errorBody, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE',
    path: '/users/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    // 409: the user wrote rows that still name them (identity-keyed-audit/03).
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
