// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { errorBody } from '@hodor/core/contract';
import { SettingsMapSchema, SettingWriteSchema, SettingKeySchema } from './setting.schemas.js';

const c = initContract();

export const settingContractBase = c.router({
  // App defaults merged with the caller's overrides; anonymous callers get
  // app defaults only.
  list: {
    method: 'GET',
    path: '/settings',
    responses: { 200: SettingsMapSchema },
  },
  setMine: {
    method: 'PUT',
    path: '/settings/:key',
    pathParams: SettingKeySchema,
    body: SettingWriteSchema,
    responses: { 204: c.noBody(), 401: errorBody },
  },
  setApp: {
    method: 'PUT',
    path: '/settings/app/:key',
    pathParams: SettingKeySchema,
    body: SettingWriteSchema,
    responses: { 204: c.noBody(), 403: errorBody },
  },
});
